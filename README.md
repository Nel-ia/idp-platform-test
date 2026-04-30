<div align="center">

# 🛠️ Internal Developer Platform

**Self-service infrastructure provisioning — VM, Database, K8s Namespace en quelques clics**

[![CI Pipeline](https://github.com/your-org/idp-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/your-org/idp-platform/actions/workflows/ci.yml)
[![Ansible Lint](https://img.shields.io/badge/ansible--lint-passing-brightgreen)](https://github.com/your-org/idp-platform/actions)
[![Molecule Tests](https://img.shields.io/badge/molecule-6%20roles%20tested-brightgreen)](ansible/roles/)
[![Backstage](https://img.shields.io/badge/backstage-1.24-9BF0E1?logo=backstage)](https://backstage.io)
[![Packer](https://img.shields.io/badge/packer-1.10-02A8EF?logo=packer)](https://packer.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[Architecture](#-architecture) • [Self-Service Portal](#-self-service-portal) • [Ansible Roles](#-ansible-roles) • [Golden AMI](#-golden-ami) • [Getting Started](#-getting-started)

</div>

---

## 📋 Overview

Ce projet implémente un **Internal Developer Platform (IDP)** complet : les développeurs provisionnent leur infrastructure (VM, base de données, namespace Kubernetes) depuis un portail Backstage, sans écrire une ligne de Terraform ou Ansible.

```
Développeur                 IDP Platform                    AWS / Kubernetes
──────────                  ────────────                    ────────────────
  │                               │                               │
  │  1. Clique "New Resource"     │                               │
  │──────────────────────────────>│                               │
  │                               │  2. Valide la requête         │
  │                               │  3. Déclenche GitHub Actions  │
  │                               │──────────────────────────────>│
  │                               │     Terraform (EC2/RDS)       │
  │                               │     Ansible (configure + CIS) │
  │                               │     Register catalog entity   │
  │  4. Notification Slack ✅     │<──────────────────────────────│
  │<──────────────────────────────│                               │
  │                               │                               │
  │  5. VM ready in ~5 min        │                               │
```

| Domaine | Technologies |
|---|---|
| **Self-Service Portal** | Backstage (React plugin TypeScript) |
| **Config Management** | Ansible (roles, playbooks, Molecule tests) |
| **Golden AMI** | Packer + Ansible (CIS hardened) |
| **Orchestration** | GitHub Actions (CI + CD self-service) |
| **Infrastructure** | Terraform (EC2, RDS, EKS namespaces) |
| **Catalog** | Backstage Software Catalog (YAML entities) |
| **Sécurité** | CIS Benchmark L1, Ansible Vault, TruffleHog, Checkov |
| **Tests** | Molecule + Testinfra (6 rôles testés) |

---

## 🏗 Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                        Backstage IDP Portal                          │
│  ┌────────────────────────────┐  ┌──────────────────────────────┐   │
│  │  Self-Service Plugin (TSX) │  │   Software Catalog           │   │
│  │  - VM provisioning UI      │  │   - Teams, Services          │   │
│  │  - DB provisioning UI      │  │   - APIs, Resources          │   │
│  │  - K8s namespace UI        │  │   - Auto-registered VMs      │   │
│  └──────────────┬─────────────┘  └──────────────────────────────┘   │
└─────────────────┼────────────────────────────────────────────────────┘
                  │ repository_dispatch
                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     GitHub Actions                                   │
│  CI: ansible-lint → molecule → packer-validate → backstage-build   │
│  CD: validate → terraform → ansible → register-catalog              │
└──────────────┬──────────────────────────┬───────────────────────────┘
               │ terraform apply           │ ansible-playbook
               ▼                          ▼
        ┌─────────────┐          ┌─────────────────────────┐
        │    AWS      │          │     Ansible Roles       │
        │  EC2 / RDS  │◄─────────│  common                 │
        │  EKS        │          │  security-hardening     │
        └─────────────┘          │  monitoring-agent       │
                                 │  docker / nginx / pg    │
                ▲                └─────────────────────────┘
                │ Built from
        ┌───────────────┐
        │  Golden AMI   │  ← Packer + Ansible (CIS L1)
        │  Ubuntu 22.04 │
        └───────────────┘
```

---

## 📁 Arborescence du Projet

```
idp-platform/
│
├── 📁 .github/
│   └── workflows/
│       ├── ci.yml                  # CI : lint, molecule, packer-validate, backstage-build
│       └── provision.yml           # CD self-service : déclenché par Backstage ou workflow_dispatch
│
├── 📁 ansible/                     # Cœur du projet — Configuration Management
│   ├── ansible.cfg                 # Config Ansible (forks, SSH, fact caching, logs)
│   ├── collections/
│   │   └── requirements.yml        # Collections Galaxy (amazon.aws, kubernetes.core, community.general...)
│   ├── inventory/
│   │   ├── group_vars/
│   │   │   └── all/
│   │   │       ├── vars.yml        # Variables globales (timezone, packages, versions)
│   │   │       └── vault.yml       # Secrets chiffrés ansible-vault (DB passwords, webhooks)
│   │   └── host_vars/              # Surcharges par host
│   ├── playbooks/
│   │   ├── provision-vm.yml        # Playbook principal : configure VM + roles sélectionnés
│   │   ├── provision-database.yml  # Init base de données post-RDS
│   │   ├── provision-k8s-namespace.yml  # Namespace + RBAC + NetworkPolicy + quotas
│   │   └── golden-ami-build.yml    # Playbook dédié Packer (hardening complet)
│   └── roles/
│       ├── common/                 # Baseline : packages, timezone, sysctl, users, MOTD
│       │   ├── tasks/main.yml
│       │   ├── defaults/main.yml
│       │   ├── handlers/main.yml
│       │   ├── templates/          # motd.j2, chrony.conf.j2, sudoers.j2...
│       │   └── molecule/default/   # Tests Docker (Ubuntu + Rocky) + Testinfra
│       │       ├── molecule.yml
│       │       └── tests/test_common.py
│       ├── security-hardening/     # CIS L1 : SSH, nftables, auditd, PAM, AIDE, fail2ban
│       │   ├── tasks/main.yml
│       │   ├── defaults/main.yml
│       │   └── templates/
│       │       ├── sshd_config.j2  # SSH hardened (ED25519, no root, no password)
│       │       ├── nftables.conf.j2
│       │       ├── audit.rules.j2
│       │       └── jail.local.j2
│       ├── monitoring-agent/       # node_exporter + promtail + textfile collector custom
│       │   ├── tasks/main.yml
│       │   └── templates/
│       │       ├── node_exporter.service.j2
│       │       ├── promtail-config.yml.j2
│       │       └── idp-metadata-exporter.sh.j2  # Métriques custom IDP
│       ├── docker/                 # Installation Docker CE + rootless optionnel
│       ├── nginx/                  # Nginx reverse proxy, TLS, security headers
│       └── postgresql/             # PostgreSQL, pg_hba.conf, backup cron
│
├── 📁 backstage/                   # Developer Portal
│   ├── packages/
│   │   ├── app/                    # Frontend React
│   │   └── backend/                # Backend Node.js
│   └── plugins/
│       ├── self-service-frontend/
│       │   └── src/
│       │       ├── SelfServicePage.tsx    # UI wizard en 4 étapes (TypeScript/React)
│       │       └── api.ts                 # Client API → GitHub Actions dispatch
│       └── self-service-backend/
│           └── src/
│               └── router.ts             # Routes Express : validation + dispatch
│
├── 📁 packer/
│   └── golden-ami.pkr.hcl          # AMI Ubuntu 22.04 hardened (CIS L1, node_exporter, cleanup)
│
├── 📁 terraform/
│   ├── modules/vm/                 # Module EC2 : Security Group, IAM role, SSM
│   └── environments/
│       ├── dev/main.tf
│       ├── staging/main.tf
│       └── prod/main.tf
│
├── 📁 catalog/
│   └── catalog-info.yaml           # Entités Backstage : System, Groups, Components, APIs, Resources
│
├── 📁 docs/
│   └── adr/
│       ├── ADR-001-ansible-choice.md     # Pourquoi Ansible vs Chef/Puppet
│       ├── ADR-002-backstage-idp.md      # Pourquoi Backstage comme portail
│       └── ADR-003-golden-ami.md         # Stratégie Golden AMI vs userdata
│
├── Makefile                        # make lint / make molecule / make provision-vm / make packer-build
└── README.md
```

---

## 🎭 Self-Service Portal

Le plugin Backstage permet aux développeurs de provisionner leur infra sans ticket manuel :

```
Étape 1 — Choisir le type de ressource
  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐
  │ 🖥️ VM        │  │ 🗄️ Database  │  │ ☸️ K8s Namespace  │
  │ EC2 + Ansible│  │ RDS Postgres │  │ RBAC + Quotas    │
  │ ~5 min       │  │ ~8 min       │  │ ~2 min           │
  └──────────────┘  └──────────────┘  └──────────────────┘

Étape 2 — Configurer (nom, env, taille...)
Étape 3 — Review
Étape 4 — Provision → GitHub Actions → Slack notification
```

Le plugin déclenche un `repository_dispatch` sur GitHub, ce qui lance le workflow `provision.yml` qui :
1. Valide le nom de ressource (regex)
2. Applique Terraform pour créer la ressource AWS
3. Lance Ansible pour configurer et durcir
4. Enregistre l'entité dans le catalog Backstage
5. Notifie le développeur sur Slack

---

## 🎭 Ansible Roles

### Hiérarchie d'application

```
Toutes les VMs          → common + security-hardening + monitoring-agent
VMs Docker              → + docker
VMs web                 → + nginx
VMs base de données     → + postgresql
```

### `common` — Baseline Configuration
- Packages essentiels, timezone Europe/Paris, hostname, sysctl hardening
- Gestion utilisateurs et clés SSH, sudoers sécurisés
- Chrony (NTP), logrotate, unattended-upgrades
- Fichier `/etc/idp-metadata` (traçabilité IDP)

### `security-hardening` — CIS Benchmark Level 1
- **SSH** : ED25519 uniquement, no root, no password, ciphers modernes
- **Firewall** : nftables avec règles default-deny
- **Auditd** : règles CIS complètes (accès fichiers sensibles, sudo, connexions réseau)
- **PAM** : politique mot de passe forte (min 14 chars, complexité)
- **AIDE** : File Integrity Monitoring avec rapport quotidien
- **fail2ban** : Protection SSH brute-force

### `monitoring-agent` — Observabilité
- **node_exporter** : métriques système (CPU, RAM, disque, réseau)
- **promtail** : logs → Loki
- **Custom metrics** : exporter textfile IDP (owner, env, ticket)

### Tests avec Molecule + Testinfra

```bash
make molecule ROLE=common
# Lance sur Ubuntu 22.04 ET Rocky Linux 9 via Docker
# Vérifie : packages, sysctl, services, permissions, fail2ban, IDP metadata...
```

---

## 📦 Golden AMI

Chaque VM est lancée depuis une AMI pré-durcie, construite avec Packer :

```
Source: ubuntu/images/hvm-ssd/ubuntu-jammy-22.04 (Canonical official)
    │
    ├── Packer provisions EC2 temporaire
    ├── ansible-local : playbooks/golden-ami-build.yml
    │     ├── role: common
    │     ├── role: security-hardening  (CIS L1)
    │     └── role: monitoring-agent
    ├── InSpec compliance check
    ├── Cleanup (machine-id, bash_history, authorized_keys)
    └── Crée AMI taggée → ami-idp-golden-YYYYMMDD-HHmmss
```

**Avantages vs userdata :**
- Démarrage ~3x plus rapide (pas de config au boot)
- Audit de conformité intégré à la build
- Rollback facile (revenir à l'AMI précédente)

---

## 🔐 Sécurité

| Pratique | Implémentation |
|---|---|
| Secrets | ansible-vault (AES256) + AWS Secrets Manager |
| SSH keys | ED25519 uniquement, no password auth |
| Scan IaC | Checkov sur les playbooks Ansible |
| Scan secrets | TruffleHog sur chaque PR |
| Conformité | CIS Benchmark Level 1 via rôle security-hardening |
| SBOM | Images Docker avec attestation Packer |
| IMDSv2 | Obligatoire sur toutes les EC2 |

---

## 🚀 Getting Started

### Prérequis

```bash
python >= 3.11
ansible-core >= 2.16
molecule >= 24.0
docker >= 24.0      # Pour les tests Molecule
packer >= 1.10
node >= 20          # Pour Backstage
```

### Installation

```bash
# 1. Cloner
git clone https://github.com/your-org/idp-platform.git
cd idp-platform

# 2. Installer les dépendances
make install

# 3. Linter le code Ansible
make lint

# 4. Tester un rôle avec Molecule
make molecule ROLE=common

# 5. Tester tous les rôles
make molecule-all
```

### Lancer Backstage en local

```bash
# Copier la config
cp backstage/app-config.example.yaml backstage/app-config.local.yaml
# Éditer avec vos tokens GitHub

make backstage-dev
# → http://localhost:3000
```

### Provisionner une VM manuellement

```bash
# Via Makefile
make provision-vm TARGET=10.10.1.50 NAME=my-test-vm ENV=dev

# Via ansible-playbook directement
ansible-playbook ansible/playbooks/provision-vm.yml \
  -i "10.10.1.50," \
  -e "vm_name=my-test-vm environment=dev owner=your-name ticket_id=LOCAL-001" \
  --private-key ~/.ssh/id_rsa \
  --diff
```

### Construire la Golden AMI

```bash
make packer-validate
make packer-build
# → ami-0xxxxxxxxxxxxxxxxx (eu-west-3)
```

---

## 🧪 Tests

```bash
# Lint uniquement
make lint

# Molecule pour un rôle spécifique
make molecule ROLE=security-hardening

# Tous les rôles (CI)
make molecule-all

# Validation packer
make packer-validate
```

---

## 📄 License

MIT — voir [LICENSE](LICENSE)

---

<div align="center">

Fait avec ❤️ pour démontrer le Platform Engineering et l'IaC Ansible

*Backstage • Ansible • Packer • GitHub Actions • Molecule • Testinfra*

</div>
