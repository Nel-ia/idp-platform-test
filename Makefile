.PHONY: help install lint test molecule packer-build backstage-dev provision-vm

SHELL  := /bin/bash
ENV    ?= dev
ROLE   ?= common

GREEN  := \033[0;32m
BLUE   := \033[0;34m
NC     := \033[0m

help: ## 📖 Afficher l'aide
	@echo -e "\n${BLUE}IDP Platform — Makefile${NC}\n"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  ${GREEN}%-30s${NC} %s\n", $$1, $$2}'
	@echo ""

# ─── Setup ────────────────────────────────────────────────────────────────────
install: ## 📦 Installer toutes les dépendances
	pip install ansible-core ansible-lint molecule molecule-plugins[docker] pytest-testinfra yamllint
	ansible-galaxy collection install -r ansible/collections/requirements.yml
	cd backstage && yarn install

# ─── Ansible ──────────────────────────────────────────────────────────────────
lint: ## 🔍 Lint Ansible (yamllint + ansible-lint)
	yamllint ansible/ -c ansible/.yamllint.yml
	ansible-lint ansible/ --profile production

syntax-check: ## ✔️  Syntax check tous les playbooks
	@for p in ansible/playbooks/*.yml; do \
		echo "Checking: $$p"; \
		ansible-playbook --syntax-check "$$p" -i ansible/inventory/localhost.ini; \
	done

molecule: ## 🧪 Tests Molecule (ROLE=common|nginx|postgresql|security-hardening)
	cd ansible/roles/$(ROLE) && molecule test

molecule-all: ## 🧪 Tests Molecule — tous les rôles
	@for role in common nginx postgresql security-hardening docker monitoring-agent; do \
		echo -e "\n${BLUE}Testing role: $$role${NC}"; \
		$(MAKE) molecule ROLE=$$role || exit 1; \
	done

# ─── Provisioning ─────────────────────────────────────────────────────────────
provision-vm: ## 🖥️  Provisionner une VM localement (TARGET=<ip>)
	ansible-playbook ansible/playbooks/provision-vm.yml \
		-i "$(TARGET)," \
		-e "vm_name=$(NAME)" \
		-e "environment=$(ENV)" \
		-e "owner=$(USER)" \
		-e "ticket_id=LOCAL-$(shell date +%s)"

provision-namespace: ## ☸️  Provisionner un namespace K8s (NAME=<ns>)
	ansible-playbook ansible/playbooks/provision-k8s-namespace.yml \
		-i ansible/inventory/ \
		-e "namespace=$(NAME)" \
		-e "owner=$(USER)" \
		-e "environment=$(ENV)"

# ─── Packer ───────────────────────────────────────────────────────────────────
packer-validate: ## ✔️  Valider le template Packer
	cd packer && packer fmt -check . && packer validate golden-ami.pkr.hcl

packer-build: ## 📦 Construire la Golden AMI
	cd packer && packer build golden-ami.pkr.hcl

# ─── Backstage ────────────────────────────────────────────────────────────────
backstage-dev: ## 🎭 Lancer Backstage en développement
	cd backstage && yarn dev

backstage-build: ## 🏗  Builder Backstage
	cd backstage && yarn build:all

backstage-test: ## 🧪 Tests Backstage
	cd backstage && yarn test:all --ci

# ─── Security ─────────────────────────────────────────────────────────────────
checkov: ## 🔐 Scan sécurité Ansible (Checkov)
	checkov -d ansible/ --framework ansible

trufflehog: ## 🔐 Scan secrets (TruffleHog)
	trufflehog filesystem . --only-verified
