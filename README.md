# Suomen NHL-pisteet

Responsiivinen sivu, joka hakee suomalaisten NHL-pelaajien tehopisteet viimeisiltä 15 pelipäivältä NHL:n Web API -rajapinnasta.

## Julkaisu

Käytä GitHub Pages -julkaisua repositoryn asetuksista:

1. Mene **Settings → Pages**.
2. Valitse **Deploy from a branch**.
3. Valitse `main` / `(root)`.
4. Avaa sivuston GitHub Pages -osoite.

## Paikallinen testaus

```bash
python3 -m http.server 8080
```

Avaa selaimella `http://localhost:8080`.

## Testaa rajapinta

```bash
curl -I https://api-web.nhle.com/v1/score/2026-12-08
```

Sivu tallentaa tulokset istuntomuistiin 10 minuutiksi. Päivitä-painike ohittaa välimuistin.

Tiedot haetaan suoraan NHL:n avoimesta rajapinnasta. Suomea tunnistetaan pelaajien `birthCountry === FIN` -tiedon perusteella.
