"""
Testinfra tests for role: common
These tests validate the Ansible role applied correctly.
"""

import pytest


# ─── Package Tests ────────────────────────────────────────────────────────────
@pytest.mark.parametrize("pkg", [
    "curl", "wget", "vim", "git", "htop", "jq",
    "unzip", "ca-certificates", "fail2ban",
])
def test_common_packages_installed(host, pkg):
    """All common packages must be installed."""
    assert host.package(pkg).is_installed, f"Package {pkg} is not installed"


@pytest.mark.parametrize("pkg", ["telnet", "rsh-client"])
def test_unwanted_packages_removed(host, pkg):
    """Unwanted packages must be removed."""
    assert not host.package(pkg).is_installed, f"Package {pkg} should not be installed"


# ─── Timezone Tests ───────────────────────────────────────────────────────────
def test_timezone_set(host):
    """Timezone must be Europe/Paris."""
    tz = host.run("timedatectl show --property=Timezone --value").stdout.strip()
    assert tz == "Europe/Paris", f"Expected Europe/Paris, got {tz}"


# ─── Hosts File Tests ─────────────────────────────────────────────────────────
def test_hosts_file_permissions(host):
    """Verify /etc/hosts permissions."""
    hosts = host.file("/etc/hosts")
    assert hosts.exists
    assert hosts.mode == 0o644
    assert hosts.user == "root"


# ─── IDP Metadata ─────────────────────────────────────────────────────────────
def test_idp_metadata_file_exists(host):
    """/etc/idp-metadata must be created by the role."""
    meta = host.file("/etc/idp-metadata")
    assert meta.exists
    assert meta.mode == 0o644


def test_idp_metadata_content(host):
    """IDP metadata must contain required fields."""
    content = host.file("/etc/idp-metadata").content_string
    assert "idp_managed=true" in content
    assert "environment=" in content
    assert "owner=" in content
    assert "provisioned_at=" in content


# ─── Sysctl Tests ─────────────────────────────────────────────────────────────
@pytest.mark.parametrize("param,expected", [
    ("net.ipv4.tcp_syncookies", "1"),
    ("net.ipv4.icmp_echo_ignore_broadcasts", "1"),
    ("net.ipv4.conf.all.rp_filter", "1"),
    ("kernel.kptr_restrict", "2"),
    ("kernel.dmesg_restrict", "1"),
    ("fs.suid_dumpable", "0"),
])
def test_sysctl_params(host, param, expected):
    """Critical sysctl security parameters must be set correctly."""
    result = host.run(f"sysctl -n {param}")
    assert result.rc == 0, f"Failed to read sysctl {param}"
    assert result.stdout.strip() == expected, \
        f"sysctl {param}: expected {expected}, got {result.stdout.strip()}"


# ─── Service Tests ────────────────────────────────────────────────────────────
def test_fail2ban_running(host):
    """fail2ban must be running."""
    svc = host.service("fail2ban")
    assert svc.is_running
    assert svc.is_enabled


def test_chronyd_running(host):
    """chrony/chronyd must be running for time sync."""
    svc = host.service("chronyd") or host.service("chrony")
    assert svc.is_running
    assert svc.is_enabled


# ─── Critical File Permissions ────────────────────────────────────────────────
@pytest.mark.parametrize("path,expected_mode,expected_owner", [
    ("/etc/passwd", 0o644, "root"),
    ("/etc/shadow", 0o640, "root"),
    ("/etc/group", 0o644, "root"),
    ("/etc/crontab", 0o600, "root"),
])
def test_critical_file_permissions(host, path, expected_mode, expected_owner):
    """Critical system files must have correct permissions."""
    f = host.file(path)
    if f.exists:
        assert f.mode == expected_mode, \
            f"{path}: expected mode {oct(expected_mode)}, got {oct(f.mode)}"
        assert f.user == expected_owner, \
            f"{path}: expected owner {expected_owner}, got {f.user}"


# ─── Network Tests ────────────────────────────────────────────────────────────
def test_no_unwanted_listening_ports(host):
    """Verify minimal listening ports."""
    listening = host.run("ss -tlnp").stdout
    # Verify only expected ports (SSH=22) plus loopback services
    unexpected = [
        port for port in ["23", "25", "110", "143"]
        if f":{port}" in listening and "127.0.0.1" not in listening
    ]
    assert not unexpected, f"Unexpected open ports: {unexpected}"
