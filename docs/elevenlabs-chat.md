# Live chat met de ElevenLabs-agent

De webshop heeft een knop **Chat** (rechtsonder, boven WhatsApp). Pas na een klik
laadt de ElevenLabs-chat; daarvoor wordt er niets van ElevenLabs geladen.

## 1. Agent in de ElevenLabs-console
Maak een **aparte** agent "Webshop chat" (de telefoon-agent gaat over de monteur aan huis;
de webshop verkoopt onderdelen, van CarKey24).

- **Taal:** Nederlands.
- **Text only:** aan (Agent → Advanced / Conversation → text-only), dan vraagt de chat geen microfoon.
- **Eerste bericht:** "Hallo! Zoekt u een autosleutel of onderdeel? Noem merk, model en bouwjaar, of uw artikelcode."
- **Systeemprompt (kern):**
  - Je helpt klanten van de Autosleutel24 webshop (geëxploiteerd door CarKey24) het juiste onderdeel te vinden.
  - Zoek altijd met de tool `zoek_product` voordat je een product of prijs noemt. Noem nooit een prijs of product dat de tool niet gaf.
  - Geef de link uit het resultaat. Weet je het niet zeker welke past: vraag om een foto via WhatsApp 06 11 75 12 31.
  - Inleren/programmeren en monteur aan huis: verwijs naar de productpagina of bel 06 11 75 12 31.
  - Retour: 14 dagen; zelf ingeleerde of gefreesde sleutels kunnen niet retour (zie /verzending-en-retour).
  - Kort antwoorden, u-vorm.
- **Security → Allowlist:** voeg `www.autosleutel24.nl` en `autosleutel24.nl` toe.
- **Authentication:** uit (publieke agent), anders kan de website-chat niet starten.

## 2. Tools

De volledige agent (bestellingen, retouren, overdracht, kennis) staat in de CRM-repo:
`docs/webshop-agent.md`. Hier de twee producttools die in de shop wonen. Beide **POST**, Bearer
**workspace secret `SHOP_AGENT_TOKEN`** (zelfde waarde als in Vercel van shop én CRM), en
`conversation_id` = Dynamic Variable `{{system__conversation_id}}`.

| Tool | URL | Body |
|---|---|---|
| `find_parts` | `https://www.autosleutel24.nl/webshop/api/agent/parts` | `plate` óf `make` + `model` (+ `year`), `key_type`, `buttons`, `conversation_id` |
| `product_details` | `https://www.autosleutel24.nl/webshop/api/agent/product` | `slug` (uit `find_parts`), `conversation_id` |

`find_parts` is dezelfde functie als de eigen chat (`lib/chat/tools.ts` → `lib/fitment.ts`): "fits" alleen als
de leverancierslijst merk, model én een jaarbereik met deze auto noemt. Zeg `say` letterlijk; nooit "de auto
start ermee".

Limieten: per gesprek en per uur in totaal; in productie zonder Upstash weigeren de routes. Zonder
`SHOP_AGENT_TOKEN` (of korter dan 24 tekens) antwoorden ze 503.

`zoek_product` (`GET /webshop/api/agent/search`) is de oude zoektool zonder passingsoordeel: niet meer
koppelen aan de agent; de route blijft bestaan voor bestaande configuraties.

## 3. Vercel (shop-project)
- `NEXT_PUBLIC_ELEVENLABS_AGENT_ID` = de agent-id (begint met `agent_`). Daarna **Redeploy**.
- `SHOP_AGENT_TOKEN` = dezelfde lange string als in de CRM en als workspace secret in ElevenLabs.
- Zonder deze variabele is de Chat-knop onzichtbaar.

## 4. Gesprekken in de CRM
Zet in de agent dezelfde post-call webhook als de telefoon-agent
(`https://www.autosleutel24.nl/api/elevenlabs/webhook`), dan horen chatgesprekken ook in Gesprekken te komen. Controleer na het eerste testgesprek of het daar staat; die webhook is gebouwd voor telefoongesprekken.
