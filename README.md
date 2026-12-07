<div align="center">

<img src="client/public/icons/icon-192.png" width="96" alt="" />

# Giftrr

**Your family's gifts, year after year.**

What is already bought for each birthday and for Christmas, what was a hit and what was not, and ideas for next time.

[![Docker image](https://github.com/nathan71370/giftrr/actions/workflows/docker.yml/badge.svg)](https://github.com/nathan71370/giftrr/actions/workflows/docker.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-black)](LICENSE)
[![Buy me a coffee](https://img.shields.io/badge/buy%20me%20a%20coffee-support-black?logo=buymeacoffee&logoColor=white)](https://buymeacoffee.com/AzRoDoRzA)

</div>

![The "Upcoming" screen: Christmas and the next birthdays, with what is already bought](docs/screenshots/upcoming.png)

## What it does

- **Upcoming**: the occasions of the next twelve months, nearest first, showing for each person what is bought, or a clearly visible "nothing bought yet".
- **Three occasions**: birthdays and Christmas come back every year on a fixed date; a "just because" gift carries its own date.
- **Idea or bought**: each person has an idea box; one click on "Bought" files the idea under their next occasion.
- **A score out of 10** once the gift has been given, to remember what went down well.
- **Shared gifts**: a gift can be for several people; it shows up for each of them and its price is counted once.
- **Year by year**: the total spent and every gift, grouped by occasion, with filters by person and by occasion.
- **Totals everywhere**: what each upcoming occasion costs, per person too, and on a person's page a total and an average score per year or per occasion.
- **AI ideas** (optional): a small model suggests gifts from the person's tastes and from what they liked before, and never suggests something already on the list.
- **Hidden mode**: hide one person's gifts and prices on every screen, for when they look at the app with you.
- **English and French**: the interface follows your browser's language, and a button switches between the two.
- **Your currency**: euros by default, changed in one click at the top right.
- Light and dark themes, designed for phones, installable as an app.

| Year by year | A person's page |
| --- | --- |
| ![The gifts of 2025 by occasion, with their scores](docs/screenshots/years.png) | ![Camille's tastes, idea box and history](docs/screenshots/person.png) |

| Dark theme | On a phone |
| --- | --- |
| ![The "Upcoming" screen in dark mode](docs/screenshots/dark.png) | ![The home screen and a gift's form on a phone](docs/screenshots/phone.png) |

## Install

You need Docker and nothing else. The image is prebuilt for `linux/amd64` and `linux/arm64`.

```bash
docker run -d --name giftrr -p 3000:3000 -v giftrr-data:/data ghcr.io/nathan71370/giftrr:latest
```

Then open http://localhost:3000. With Docker Compose, grab [`compose.yaml`](compose.yaml) and run:

```bash
docker compose up -d
```

To try it with a made-up family (on an empty database only):

```bash
docker exec giftrr node server/dist/seed.js
```

Add `fr` at the end of that command for a French-speaking family.

> [!WARNING]
> **Giftrr has no login.** Anyone who can reach the address can read and change everything. Keep it on your local network or behind a VPN (Tailscale, WireGuard…), or put it behind a proxy that asks for a password. Never expose it to the Internet as is.

### Behind Traefik

[`compose.traefik.yaml`](compose.traefik.yaml) publishes no port and lets Traefik route your hostname:

```bash
GIFTRR_HOST=gifts.example.com docker compose -f compose.traefik.yaml up -d
```

Traefik's network and entrypoint are set with `TRAEFIK_NETWORK` and `TRAEFIK_ENTRYPOINT`. To protect access, add an authentication middleware (`basicAuth`, `forwardAuth`) to the `giftrr` router.

## Configuration

Everything is optional. Set the variables in the environment or in a `.env` file next to the Compose file (template: [`.env.example`](.env.example)).

| Variable | Purpose | Default |
| --- | --- | --- |
| `GIFTRR_PORT` | port published on the host (`compose.yaml`) | `3000` |
| `GIFTRR_TZ` | time zone that decides what "today" is: a gift becomes "given" at midnight, local time | `Europe/Paris` |
| `GIFTRR_CURRENCY` | starting currency (ISO code: `EUR`, `USD`, `GBP`…), until someone picks another one in the app | `EUR` |
| `LLM_API_KEY` | key for the AI ideas; without it, only the Ideas screen is switched off | none |
| `LLM_PROVIDER` | `openai` (any OpenAI-compatible service) or `anthropic` (Claude) | guessed from the key |
| `LLM_BASE_URL` | address of an OpenAI-compatible service (ignored with Claude) | Groq |
| `LLM_MODEL` | model to use | `openai/gpt-oss-20b`, or `claude-opus-5-5` with Claude |
| `GIFTRR_HOST` | hostname (`compose.traefik.yaml`, required there) | none |
| `TRAEFIK_NETWORK`, `TRAEFIK_ENTRYPOINT` | Traefik's Docker network and entrypoint | `traefik`, `websecure` |

### AI ideas

It works with any service that speaks the OpenAI API: [Groq](https://console.groq.com/keys) (free key, the default), OpenAI, OpenRouter, or an [Ollama](https://ollama.com) at home (`LLM_BASE_URL=http://ollama:11434/v1`, any key).

It also works with [Claude](https://platform.claude.com/): put an Anthropic key (`sk-ant-…`) in `LLM_API_KEY` and Giftrr talks to the Anthropic API directly. `LLM_MODEL` picks the model (`claude-opus-5-5` by default, `claude-haiku-5-5` for a cheaper one).

On each request, Giftrr sends that service the first name, age, relationship, tastes and gift history of the chosen person, and nothing else. If you do not want anything to leave your network, leave the key empty or point to a local model.

## Data and backup

Everything lives in one SQLite file, `giftrr.db`, in the volume mounted on `/data`. To back it up, copy that volume, or use **People → Export my data**, which downloads the whole database as JSON. There is no import: the export is a readable archive.

## Good to know

- "Given" is not a checkbox: a bought gift becomes given on the day of the occasion, and that is when you can score it.
- A 29 February birthday is celebrated on the 28th in non-leap years.
- A birthday gift is for one person; Christmas and "just because" gifts can be shared.
- The language is chosen per device: your browser's language at first, then whatever you pick with the EN/FR button. Error messages and AI ideas follow it.
- The currency is shared by every device: pick it with the button at the top right. Changing it converts nothing, it only changes how prices are written.
- Adding a language means one dictionary in [`client/src/i18n.ts`](client/src/i18n.ts) and one in [`server/src/messages.ts`](server/src/messages.ts), plus the AI prompt in `server/src/ideas.ts`.

## Development

Node 24. The server is [Hono](https://hono.dev) with `node:sqlite`; the client is React and Vite, with no component library.

```bash
npm install
npm run seed       # demo family (empty database only); `npm run seed -- fr` for French
npm run dev        # client on http://localhost:5187, API on port 3007
npm test
npm run typecheck
```

To build the image yourself instead of pulling it:

```bash
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

Contributions are welcome: open an issue to discuss it, then a pull request with its tests.

## Support

Giftrr is free and will stay free. If it is useful to you, you can buy me a coffee.

<a href="https://buymeacoffee.com/AzRoDoRzA"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="60" width="217" /></a>

## License

[MIT](LICENSE).
