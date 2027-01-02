<div align="center">

<img src="client/public/icons/icon-192.png" width="96" alt="" />

# Giftrr

**Your family's gifts, year after year.**

What is already bought for each birthday and for Christmas, what was a hit and what was not, and ideas for next time.

[![Docker image](https://github.com/nathan71370/giftrr/actions/workflows/docker.yml/badge.svg)](https://github.com/nathan71370/giftrr/actions/workflows/docker.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-black)](LICENSE)

<a href="https://buymeacoffee.com/AzRoDoRzA"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

</div>

![The "Upcoming" screen: Christmas and the next birthdays, with what is already bought](docs/screenshots/upcoming.png)

## What it does

- **Upcoming**: the occasions of the next twelve months, nearest first, showing for each person what is bought, or a clearly visible "nothing bought yet".
- **Birthdays**: every birthday you want to remember, nearest first, with the days left and the age they turn. People can be "birthday only": you wish them a happy birthday but buy them nothing, so they stay out of the gift screens.
- **Three occasions**: birthdays and Christmas come back every year on a fixed date; a "just because" gift carries its own date.
- **Your own occasions**: Valentine's Day, Mother's Day, a wedding anniversary… create an occasion that comes back every year, on a fixed date or on a day such as "the last Sunday of May", for one or several people. It shows up in Upcoming just like Christmas.
- **Idea or bought**: each person has an idea box; one click on "Bought" files the idea under their next occasion.
- **Product link**: paste the address of the product page on an idea or a gift, and open it again in one click on the day you buy.
- **Share to Giftrr**: on Android, with the app installed, "Share" a product page to Giftrr and the idea form opens with the name and the link filled in; only the person is left to pick.
- **Already given**: while you type an idea, Giftrr warns you when a gift with a close name was already given to that person, and says when.
- **Gifts received**: note what each person gave you and for which occasion; their page then shows both ways, handy when you look for an idea.
- **A score out of 10** once the gift has been given, to remember what went down well.
- **Shared gifts**: a gift can be for several people; it shows up for each of them and its price is counted once.
- **Year by year**: the total spent and every gift, grouped by occasion, with filters by person and by occasion.
- **Totals everywhere**: what each upcoming occasion costs, per person too, and on a person's page a total and an average score per year or per occasion.
- **Budgets**: set an amount per person for Christmas or for a birthday, and see what is already spent and what is left, person by person.
- **AI ideas** (optional): a small model suggests gifts from the person's tastes and from what they liked before, and never suggests something already on the list. The last suggestions stay on the page for each person, so you find them again without asking twice.
- **MCP server** (optional): your AI assistant can read people, birthdays and gifts, and note ideas.
- **Accounts** (optional): sign in through your OpenID Connect provider and each person of the household has their own gifts; a gift "given with" someone is seen by both, and nobody sees a gift meant for them.
- **Hidden mode**: hide one person's gifts and prices on every screen, for when they look at the app with you.
- **English and French**: the interface follows your browser's language, and a button switches between the two.
- **Your currency**: euros by default, changed in one click at the top right.
- Light and dark themes, designed for phones, installable as an app.

| Birthdays | People |
| --- | --- |
| ![The "Birthdays" screen: a quick-add form, then the next birthdays with the age they turn and whether a gift is ready](docs/screenshots/birthdays.png) | ![The "People" screen: people whose gifts are tracked, then the birthday-only ones with a "Track their gifts" button](docs/screenshots/people.png) |

| Year by year | A person's page |
| --- | --- |
| ![The gifts of 2025 by occasion, with their scores](docs/screenshots/years.png) | ![Camille's tastes, idea box and history](docs/screenshots/person.png) |

| Dark theme | On a phone |
| --- | --- |
| ![The "Upcoming" screen in dark mode](docs/screenshots/dark.png) | ![The "Birthdays" screen and a gift's form on a phone](docs/screenshots/phone.png) |

## Install

You need Docker and nothing else. The image is prebuilt for `linux/amd64` and `linux/arm64`.

```bash
docker run -d --name giftrr -p 3000:3000 -v giftrr-data:/data ghcr.io/nathan71370/giftrr:latest
```

Then open http://localhost:3000. With Docker Compose, grab [`compose.yaml`](compose.yaml) and run:

```bash
docker compose up -d
```

To try it with a made-up family and a few birthday-only friends (on an empty database only):

```bash
docker exec giftrr node server/dist/seed.js
```

Add `fr` at the end of that command for a French-speaking family.

> [!WARNING]
> **Giftrr has no login unless you set one up** (see [Accounts](#accounts)). Without it, anyone who can reach the address can read and change everything. Keep it on your local network or behind a VPN (Tailscale, WireGuard…), or put it behind a proxy that asks for a password. Never expose it to the Internet as is.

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
| `LLM_MODEL` | model to use | `openai/gpt-oss-20b`, or `claude-opus-5-6` with Claude |
| `MCP_TOKEN` | token of the MCP server on `/mcp`; without it, the MCP server is switched off | none |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `APP_URL` | sign-in through an OpenID Connect provider, see [Accounts](#accounts); without `OIDC_ISSUER`, no login | none |
| `HOME_URL` | address of a start page listing your apps (`https://start.example.com`): a home button in the header leads there; without it, no button | none |
| `BIRTHDAYS_PUBLIC` | with sign-in on, `true` keeps `GET /api/birthdays` readable without a session | off |
| `GIFTRR_HOST` | hostname (`compose.traefik.yaml`, required there) | none |
| `TRAEFIK_NETWORK`, `TRAEFIK_ENTRYPOINT` | Traefik's Docker network and entrypoint | `traefik`, `websecure` |

### Accounts

Out of the box Giftrr has no login: everyone who reaches it sees everything. Set `OIDC_ISSUER` and it signs people in through your OpenID Connect provider (Authentik, Keycloak, Pocket ID…), so that several people of a household share one Giftrr without spoiling each other's surprises:

- **People and occasions are one list**, shared by every account.
- **Gifts, ideas, budgets, AI suggestions and gifts received belong to the account that noted them.** Nobody else sees them.
- **A gift can be "given with" other accounts**: they see it and can change it. That is how two partners prepare the gift they give together to a parent.
- **"In the list, you are…"** (bottom of the People screen): say which person you are, and you leave your own screens; a gift for you is never shown to you, not even one marked as given with you.

Register a client at the provider with the redirect URI `<APP_URL>/auth/callback` (and `<APP_URL>/` as post-logout redirect URI), then set:

| Variable | Purpose | Default |
| --- | --- | --- |
| `OIDC_ISSUER` | issuer URL of the provider; sign-in is on once it is set | none |
| `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | the client registered at the provider | `giftrr`, none |
| `APP_URL` | public address of Giftrr, e.g. `https://gifts.example.com` | `https://<GIFTRR_HOST>` behind Traefik |
| `OIDC_SCOPES` | scopes to request | `openid profile email groups` |
| `OIDC_ADMIN_GROUP` | members of this group are admins | `admin` |
| `OIDC_ALLOWED_GROUPS` | comma-separated; only these groups (and admins) get in. Leave unset when the provider already decides who may use the client | none |

Turning sign-in on for a Giftrr that already holds data: the first **admin** who signs in receives everything that was noted before (gifts, budgets, received gifts). The others start with the shared list of people and nothing else. Sign-in is the work of [oidc-app-auth](https://github.com/nathan71370/oidc-app-auth).

With sign-in on, the MCP server and `GET /api/birthdays` (with the MCP token as `Authorization: Bearer`, or without anything when `BIRTHDAYS_PUBLIC=true`) show what that first admin sees.

### AI ideas

It works with any service that speaks the OpenAI API: [Groq](https://console.groq.com/keys) (free key, the default), OpenAI, OpenRouter, or an [Ollama](https://ollama.com) at home (`LLM_BASE_URL=http://ollama:11434/v1`, any key).

It also works with [Claude](https://platform.claude.com/): put an Anthropic key (`sk-ant-…`) in `LLM_API_KEY` and Giftrr talks to the Anthropic API directly. `LLM_MODEL` picks the model (`claude-opus-5-6` by default, `claude-haiku-5-5` for a cheaper one).

On each request, Giftrr sends that service the first name, age, relationship, tastes and gift history of the chosen person, and nothing else. If you do not want anything to leave your network, leave the key empty or point to a local model.

### Birthdays

The **Birthdays** screen lists everyone who has a birthday, grouped by today, the next 7 days, the rest of the month, then month by month. The year of birth is optional: without it, no age is shown. For people with gift tracking, it also says whether a gift is bought, an idea is noted, or nothing is ready for that birthday.

The quick-add form at the top creates a "birthday only" person: they show up in Birthdays and nowhere else (not in Upcoming, Christmas, the totals or the AI ideas). The **People** screen keeps the two apart: "Gifts tracked" first, then "Birthday only". One click on **Track their gifts** moves someone to the first group, and **Switch to birthday only**, at the bottom of a person's page, moves them back (the same switch is in a person's details). Gifts already noted are kept while tracking is off and come back when it is on again.

To move a whole birthday calendar in, send a list to the import:

```bash
curl -X POST http://localhost:3000/api/birthdays/import \
  -H 'content-type: application/json' \
  -d '[{"name": "Grace", "birthday": "--12-11"}, {"name": "Oliver", "birthday": "1990-12-23"}]'
```

`birthday` is `YYYY-MM-DD`, or `--MM-DD` (also `MM-DD`) when the year is unknown. New names become birthday-only people. A name already in the list (case and accents ignored) is never duplicated: its birthday is only filled in when it is missing, or its year when the day and month match. The answer lists what was `created`, `completed` and `skipped` (with a reason: `already_set`, `different`, `invalid_name`, `invalid_birthday`), so running the same import twice changes nothing. At most 1000 lines per call.

`GET /api/birthdays?days=30` returns the birthdays of the next 30 days (everyone's without `days`).

### MCP server

Giftrr can serve an [MCP](https://modelcontextprotocol.io) endpoint on `/mcp` (Streamable HTTP, stateless, JSON answers) so that an AI assistant reads your data and notes ideas. It is off until you set `MCP_TOKEN`; every request must then carry `Authorization: Bearer <MCP_TOKEN>`. `/mcp` is therefore protected even without sign-in, but anyone who holds the token reads everything: keep it secret and keep the same network rules as for the app.

```bash
claude mcp add --transport http giftrr http://localhost:3000/mcp --header "Authorization: Bearer $MCP_TOKEN"
```

| Tool | Arguments | What it does |
| --- | --- | --- |
| `list_people` | none | everyone, with their birthday, relationship, tastes, and the `giftTracking` and `hidden` flags |
| `upcoming_birthdays` | `days` (optional, 30 by default, 0 to 366) | birthdays of the next days, with the age they turn and whether a gift is ready |
| `list_gifts` | `person`, `year`, `include_hidden` (all optional) | gifts and ideas, past and upcoming (`idea`, `planned`, `given`) |
| `add_idea` | `person`, `title`, then optional `note`, `price`, `place` (a shop or a link) | notes an idea in that person's idea box |
| `add_birthday` | `name`, `birthday` | same rules as the import, for one person |

`person` is a name (case and accents ignored) or an id from `list_people`. The gifts of a person in hidden mode come back without their title, price, place, note or score unless the assistant passes `include_hidden: true`, and `upcoming_birthdays` does not say whether their gift is ready. `add_idea` is refused for a birthday-only person.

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

Node 26. The server is [Hono](https://hono.dev) with `node:sqlite`; the client is React and Vite, with no component library.

```bash
npm install
npm run seed       # demo family and birthdays (empty database only); `npm run seed -- fr` for French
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

Giftrr is free and stays that way. If it is useful to you, you can buy me a coffee.

<a href="https://buymeacoffee.com/AzRoDoRzA"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="48"></a>

## License

[MIT](LICENSE).
