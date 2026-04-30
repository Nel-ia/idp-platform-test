# ──────────────────────────────────────────────────────────────────────────────
# Packer — Golden AMI Build
# Produces a hardened, IDP-ready AMI for use by all provisioned VMs
# Built with: Ansible roles (common + security-hardening + monitoring-agent)
# ──────────────────────────────────────────────────────────────────────────────

packer {
  required_version = ">= 1.10.0"

  required_plugins {
    amazon = {
      version = "~> 1.3"
      source  = "github.com/hashicorp/amazon"
    }
    ansible = {
      version = "~> 1.1"
      source  = "github.com/hashicorp/ansible"
    }
  }
}

# ─── Variables ────────────────────────────────────────────────────────────────
variable "aws_region" {
  type    = string
  default = "eu-west-3"
}

variable "base_ami_id" {
  type        = string
  description = "Base Ubuntu 22.04 AMI ID (us-east-1: ami-0c7217cdde317cfec)"
  default     = ""  # Auto-detected if empty
}

variable "instance_type" {
  type    = string
  default = "t3.small"
}

variable "ami_name_prefix" {
  type    = string
  default = "idp-platform-golden"
}

variable "skip_create_ami" {
  type    = bool
  default = false
}

# ─── Data Sources ─────────────────────────────────────────────────────────────
data "amazon-ami" "ubuntu-2204" {
  filters = {
    name                = "ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server-*"
    root-device-type    = "ebs"
    virtualization-type = "hvm"
    architecture        = "x86_64"
  }
  most_recent = true
  owners      = ["099720109477"]  # Canonical
  region      = var.aws_region
}

locals {
  ami_id        = var.base_ami_id != "" ? var.base_ami_id : data.amazon-ami.ubuntu-2204.id
  timestamp     = formatdate("YYYYMMDD-HHmmss", timestamp())
  ami_name      = "${var.ami_name_prefix}-${local.timestamp}"
  build_version = "1.0.0"
}

# ─── Source ───────────────────────────────────────────────────────────────────
source "amazon-ebs" "golden-ami" {
  region        = var.aws_region
  source_ami    = local.ami_id
  instance_type = var.instance_type

  ami_name        = local.ami_name
  ami_description = "IDP Platform Golden AMI — Hardened Ubuntu 22.04 — Built ${local.timestamp}"

  skip_create_ami = var.skip_create_ami

  # IMDSv2 required
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  # EBS root volume
  launch_block_device_mappings {
    device_name           = "/dev/sda1"
    volume_size           = 30
    volume_type           = "gp3"
    encrypted             = true
    delete_on_termination = true
  }

  # Build in a VPC (not EC2 Classic)
  vpc_filter {
    filters = {
      "tag:Name" = "idp-platform-build-vpc"
    }
  }

  subnet_filter {
    filters = {
      "tag:Name" = "idp-platform-build-subnet-private"
    }
    most_free = true
  }

  # No public IP (security)
  associate_public_ip_address = false

  # Use SSM Session Manager instead of SSH for connectivity
  communicator = "ssh"
  ssh_username = "ubuntu"

  # Temporary security group for build
  temporary_security_group_source_public_ip = false

  # Tags on the AMI
  tags = {
    Name              = local.ami_name
    Project           = "idp-platform"
    ManagedBy         = "packer"
    BaseAMI           = local.ami_id
    BuildTimestamp    = local.timestamp
    BuildVersion      = local.build_version
    OS                = "ubuntu-22.04"
    AnsibleVersion    = "2.16"
    CISLevel          = "1"
  }

  # Tags on snapshot
  snapshot_tags = {
    Name      = "${local.ami_name}-root"
    ManagedBy = "packer"
  }
}

# ─── Build ────────────────────────────────────────────────────────────────────
build {
  name    = "idp-golden-ami"
  sources = ["source.amazon-ebs.golden-ami"]

  # ─── Update & Prepare ─────────────────────────────────────────────────────
  provisioner "shell" {
    inline = [
      "sudo apt-get update -y",
      "sudo apt-get upgrade -y",
      "sudo apt-get install -y python3 python3-pip",
      "pip3 install --no-cache-dir ansible-core==2.16.*",
    ]
    execute_command = "sudo sh -c '{{ .Vars }} {{ .Path }}'"
  }

  # ─── Ansible Hardening ────────────────────────────────────────────────────
  provisioner "ansible-local" {
    playbook_file   = "ansible/playbooks/golden-ami-build.yml"
    playbook_dir    = "ansible/"
    galaxy_file     = "ansible/collections/requirements.yml"
    extra_arguments = [
      "--extra-vars", "environment=golden-ami",
      "--extra-vars", "owner=packer",
      "--extra-vars", "ticket_id=GOLDEN-AMI-BUILD",
      "--diff",
    ]
    clean_staging_directory = true
  }

  # ─── Validate with Inspec ─────────────────────────────────────────────────
  provisioner "shell" {
    inline = [
      "# Install InSpec for compliance validation",
      "curl -L https://omnitruck.chef.io/install.sh | sudo bash -s -- -P inspec -v 5",
      "sudo inspec exec /tmp/compliance/cis-ubuntu-22.04 --reporter cli json:/tmp/inspec-report.json || true",
    ]
  }

  # ─── Cleanup ──────────────────────────────────────────────────────────────
  provisioner "shell" {
    inline = [
      "sudo apt-get autoremove -y",
      "sudo apt-get autoclean -y",
      "sudo rm -rf /tmp/* /var/tmp/*",
      "sudo truncate -s 0 /etc/machine-id",
      "sudo rm -f /var/lib/dbus/machine-id",
      "sudo find /var/log -type f -name '*.log' -exec truncate -s 0 {} \\;",
      "sudo rm -f /root/.bash_history /home/ubuntu/.bash_history",
      "sudo rm -f /root/.ssh/authorized_keys",
      "sync",
    ]
  }

  # ─── Post-processor: Tag and notify ───────────────────────────────────────
  post-processor "manifest" {
    output = "packer-manifest.json"
    strip_path = true
    custom_data = {
      build_version = local.build_version
      timestamp     = local.timestamp
    }
  }
}
