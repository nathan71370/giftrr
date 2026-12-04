<div align="center">

<img src="client/public/icons/icon-192.png" width="96" alt="" />

# Giftrr

**Les cadeaux de la famille, année après année.**

Ce qui est déjà acheté pour chaque anniversaire et pour Noël, ce qui a plu ou non, et des idées pour la prochaine fois.

[![Image Docker](https://github.com/nathan71370/giftrr/actions/workflows/docker.yml/badge.svg)](https://github.com/nathan71370/giftrr/actions/workflows/docker.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-black)](LICENSE)

</div>

![L'écran « À venir » : Noël et les anniversaires qui approchent, avec ce qui est déjà acheté](docs/screenshots/a-venir.png)

> **In short (English).** Giftrr is a small self-hosted app to keep track of the gifts you give to your family: who, which occasion, which year, how much, and a score out of 10 once it has been given. It runs as a single Docker container with a SQLite file. The interface is in French only for now; translations are welcome.

## Ce que ça fait

- **À venir** : les occasions des douze prochains mois, de la plus proche à la plus lointaine, avec pour chaque personne ce qui est acheté, ou un « Rien d'acheté » bien visible.
- **Trois occasions** : l'anniversaire et Noël reviennent chaque année à date fixe, le « plaisir d'offrir » porte sa propre date.
- **Idée ou acheté** : chaque personne a sa boîte à idées ; un clic sur « Acheté » range l'idée dans la prochaine occasion.
- **Une note sur 10** une fois le cadeau offert, pour se souvenir de ce qui a plu.
- **Cadeaux communs** : un cadeau peut être pour plusieurs personnes ; il apparaît chez chacune et son prix n'est compté qu'une fois.
- **Année par année** : le total dépensé et tous les cadeaux, par occasion.
- **Des idées par IA** (facultatif) : un petit modèle propose des cadeaux à partir des goûts de la personne et de ce qui a déjà plu, sans jamais reproposer l'existant.
- Clair et sombre, pensé pour le téléphone, installable comme une application.

| Année par année | La fiche d'une personne |
| --- | --- |
| ![Les cadeaux de 2025 par occasion, avec leur note](docs/screenshots/annees.png) | ![Les goûts de Camille, sa boîte à idées et son historique](docs/screenshots/personne.png) |

| Thème sombre | Sur téléphone |
| --- | --- |
| ![L'écran « À venir » en sombre](docs/screenshots/sombre.png) | ![L'accueil et le formulaire d'un cadeau sur téléphone](docs/screenshots/telephone.png) |

## Installation

Il faut Docker, rien d'autre. L'image est déjà construite (`linux/amd64` et `linux/arm64`).

```bash
docker run -d --name giftrr -p 3000:3000 -v giftrr-data:/data ghcr.io/nathan71370/giftrr:latest
```

Puis ouvre http://localhost:3000. Avec Docker Compose, récupère [`compose.yaml`](compose.yaml) et lance :

```bash
docker compose up -d
```

Pour essayer avec une famille fictive (sur une base vide uniquement) :

```bash
docker exec giftrr node server/dist/seed.js
```

> [!WARNING]
> **Giftrr n'a pas de connexion.** Quiconque atteint l'adresse peut tout lire et tout modifier. Garde-le sur ton réseau local ou derrière un VPN (Tailscale, WireGuard…), ou place-le derrière un proxy qui demande un mot de passe. Ne l'expose jamais tel quel sur Internet.

### Derrière Traefik

[`compose.traefik.yaml`](compose.traefik.yaml) ne publie aucun port et laisse Traefik router ton nom d'hôte :

```bash
GIFTRR_HOST=cadeaux.exemple.fr docker compose -f compose.traefik.yaml up -d
```

Le réseau et le point d'entrée de Traefik se règlent par `TRAEFIK_NETWORK` et `TRAEFIK_ENTRYPOINT`. Pour protéger l'accès, ajoute un middleware d'authentification (`basicAuth`, `forwardAuth`) au routeur `giftrr`.

## Réglages

Tout est facultatif. Les variables se posent dans l'environnement ou dans un fichier `.env` à côté du fichier Compose (modèle : [`.env.example`](.env.example)).

| Variable | Sert à | Par défaut |
| --- | --- | --- |
| `GIFTRR_PORT` | port publié sur la machine (`compose.yaml`) | `3000` |
| `GIFTRR_TZ` | fuseau qui décide de « aujourd'hui » : un cadeau devient « offert » à minuit, heure locale | `Europe/Paris` |
| `LLM_API_KEY` | clé de l'IA à idées ; sans elle, seul l'écran Idées est éteint | aucune |
| `LLM_BASE_URL` | adresse d'un service « compatible OpenAI » | Groq |
| `LLM_MODEL` | modèle à utiliser | `openai/gpt-oss-20b` |
| `GIFTRR_HOST` | nom d'hôte (`compose.traefik.yaml`, obligatoire dans ce cas) | aucun |
| `TRAEFIK_NETWORK`, `TRAEFIK_ENTRYPOINT` | réseau Docker et point d'entrée de Traefik | `traefik`, `websecure` |

### L'IA à idées

Elle fonctionne avec n'importe quel service qui parle l'API d'OpenAI : [Groq](https://console.groq.com/keys) (clé gratuite, réglage par défaut), OpenAI, OpenRouter, ou un [Ollama](https://ollama.com) chez toi (`LLM_BASE_URL=http://ollama:11434/v1`, une clé quelconque).

À chaque demande, Giftrr envoie à ce service le prénom, l'âge, le lien, les goûts et l'historique des cadeaux de la personne choisie, et rien d'autre. Si tu ne veux rien envoyer à l'extérieur, laisse la clé vide ou pointe vers un modèle local.

## Données et sauvegarde

Tout tient dans un fichier SQLite, `giftrr.db`, dans le volume monté sur `/data`. Pour le sauvegarder, copie ce volume, ou utilise **Personnes → Exporter mes données**, qui télécharge toute la base en JSON. Il n'y a pas d'import : l'export sert d'archive lisible.

## Bon à savoir

- « Offert » ne se coche pas : un cadeau acheté devient offert le jour de l'occasion, et c'est à ce moment qu'on peut le noter.
- Un anniversaire du 29 février se fête le 28 les années non bissextiles.
- Un cadeau d'anniversaire est pour une seule personne ; Noël et plaisir d'offrir acceptent les cadeaux communs.
- Les prix sont en euros et l'interface est en français.

## Développement

Node 24. Le serveur est en [Hono](https://hono.dev) avec `node:sqlite`, le client en React et Vite, sans bibliothèque de composants.

```bash
npm install
npm run seed       # famille de démonstration (base vide seulement)
npm run dev        # client sur http://localhost:5187, API sur le port 3007
npm test
npm run typecheck
```

Pour construire l'image toi-même au lieu de la tirer :

```bash
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

Les contributions sont les bienvenues : ouvre un ticket pour en discuter, puis une demande de fusion avec ses tests.

## Licence

[MIT](LICENSE).
