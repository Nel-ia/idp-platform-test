# ADR-001: Choix d'Ansible pour le Configuration Management

**Date** : 2024-04-15
**Statut** : Accepté
**Décideurs** : Platform Team

## Contexte

La plateforme IDP doit configurer et durcir des serveurs provisionnés à la demande par les développeurs. Plusieurs outils de configuration management ont été évalués.

## Décision

Nous utilisons **Ansible** comme outil principal de configuration management.

## Options évaluées

| Critère | Ansible | Chef | Puppet | SaltStack |
|---|---|---|---|---|
| Courbe d'apprentissage | ✅ Faible | ❌ Élevée | ❌ Élevée | 🟡 Moyenne |
| Agentless | ✅ Oui | ❌ Non | ❌ Non | 🟡 Optionnel |
| Idempotence | ✅ Oui | ✅ Oui | ✅ Oui | ✅ Oui |
| Tests (Molecule) | ✅ Excellent | 🟡 Bien | 🟡 Bien | 🟡 Bien |
| Intégration CI/CD | ✅ Native | 🟡 Bien | 🟡 Bien | 🟡 Bien |

## Conséquences

**Positives :**
- Pas d'agent à maintenir sur les VMs
- Playbooks lisibles en YAML par toute l'équipe
- Molecule permet de tester les rôles avec Docker

**Négatives :**
- Performance moindre sur très gros parcs (>500 hosts)
- Pas de gestion d'état native (contrairement à Puppet)

## Notes

Pour les besoins IDP (< 200 VMs par environnement), Ansible est largement suffisant.
