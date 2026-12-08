# Leijonat NHL:ssä

Suomenkielinen, responsiivinen sivu suomalaisten NHL-pelaajien tehopisteiden seuraamiseen viimeisiltä 15 pelipäivältä. Ottelupäivä lasketaan päiväksi, jolloin vähintään yksi NHL-ottelu on pelattu.

## Käyttö

Avaa `index.html` selaimessa tai julkaise tiedostot staattisena sivuna (esimerkiksi GitHub Pagesissa). Sivu hakee tulokset suoraan NHL:n avoimesta rajapinnasta (`api-web.nhle.com`), joten verkkoyhteys tarvitaan. Käyttäjä voi hakea pelaajia, rajata joukkueen mukaan ja päivittää tiedot.

Sivu tarkistaa ottelupäiviä taaksepäin enintään 90 päivää, hakee kyseisten otteluiden boxscoret ja tunnistaa suomalaiset aktiivisten joukkuekokoonpanojen syntymämaan avulla. Tulos tallennetaan istuntokohtaiseen välimuistiin viideksi minuutiksi.

## Tiedostot

- `index.html` — sivun rakenne
- `styles.css` — ulkoasu ja mobiilinäkymä
- `app.js` — NHL-tietojen haku ja pistepörssin muodostus
