# Domora – dnevne produkcijske kopije

Ta manjši paket je namenjen obstoječi Domori 1.2 in razporeditvi, v kateri sta
razvojna mapa Domora in produkcijska mapa Domora-live znotraj glavne mape Domora.

## Namestitev

1. Vsebino ZIP-a razširi neposredno v produkcijsko mapo:
   `C:\Users\blazb\Documents\LocalProjects\Domora\Domora-live`.
   Prepiši priložene datoteke. ZIP ne vsebuje `.env` ali podatkov.
2. V terminalu te produkcijske mape izvedi:

```powershell
node scripts/configure-backups.mjs
docker compose -p domora -f compose.yaml config --quiet
```

Nadaljuj, če sta oba ukaza uspela. Prvi ukaz preveri produkcijsko okolje ter
prilagodi samo poti za backup/restore v produkcijski konfiguraciji in pripravo
produkcijske mape za kopije. Ne spreminja razvojnega YAML-a, SMTP-ja ali gesel.

```powershell
docker compose -p domora -f compose.yaml up -d --build --no-deps backup
docker compose -p domora -f compose.yaml logs --tail 50 backup
```

Produkcijska baza mora že delovati. Ponovno se zgradi in zažene samo storitev
backup projekta domora. Razvoj in ProRačuni ostanejo nedotaknjeni. Če je baza
ustavljena, najprej uporabi `node scripts/runtime.mjs prod start`.

## Lokacija in urnik

Kopije so v glavni mapi projekta, zunaj obeh aplikacijskih map:

`C:\Users\blazb\Documents\LocalProjects\Domora\backups\domora-live\LLLL-MM-DD\`

Primer: `backups\domora-live\2026-11-10\domora-2026-11-10T14-00-00-000Z.tar.gz`.
Mapa uporablja slovenski koledarski datum; čas v imenu arhiva je UTC.

Kopija nastane ob vsakem zagonu storitve backup in nato vsak dan ob 03:00 po
slovenskem času (produkcijska konfiguracija že določa TZ=Europe/Ljubljana).
Če je računalnik izklopljen ali Docker ne deluje, kopije takrat ni; nova nastane
ob naslednjem zagonu storitve. Ponesrečena načrtovana kopija se zabeleži v log,
ponovni poskus lahko sprožiš z ročnim ukazom spodaj.

Arhiv vsebuje samo produkcijsko bazo domora ter njene dokumente/priponke in
manifest za obnovitev. Razvojna baza ni vključena.

## Hramba

- Ohrani se zadnjih 15 dni, za katere obstaja uspešna kopija.
- Ob več kopijah istega dne ostane zadnja uspešna kopija tega dne.
- Stare kopije se pobrišejo šele po uspešnem shranjevanju novega arhiva.
- Med obnovitvijo se izbrani izvorni arhiv začasno zaščiti pred brisanjem, tudi
  če je starejši. Po obnovitvi naslednja uspešna kopija ponovno uveljavi mejo 15.
- Prejšnji arhivi v `Domora-live\backups` se ne brišejo ali premikajo. Zanje nova
  pravila hrambe ne veljajo; po preverjanju novih kopij jih lahko ločeno urediš.
- Uporabniške datoteke in simbolne povezave v mapi kopij se ne brišejo. Arhivov
  ne preimenuj, ker je prepoznavanje dnevnih kopij odvisno od njihovih imen.

Ročna kopija iz produkcijske mape:

```powershell
node scripts/runtime.mjs prod backup
```

## Obnovitev

Iz produkcijske mape uporabi dejansko ime izbranega arhiva:

```powershell
node scripts/restore.mjs ../backups/domora-live/2026-11-10/DEJANSKO-IME-ARHIVA.tar.gz --confirm
```

Obnovitev prepiše produkcijsko bazo in dokumente. Pred tem naredi varnostno
kopijo trenutnega stanja in ohrani izbrani izvorni arhiv. Razvoj ostane ločen.
Prejšnji format arhiva ostaja podprt; če obnavljaš staro kopijo iz prejšnje
lokacije, jo najprej kopiraj neposredno v glavno `backups\domora-live` ali v
njeno ustrezno dnevno podmapo in podaj novo pot.

## Preverjanje in Git

Preverjenih je šest preizkusov datumov, 15-dnevne hrambe, ponovljenega dne,
zaščite arhiva za obnovitev, nedotaknjenih tujih datotek in namestitve samo za
produkcijo. Preverjena je sintaksa skript. Dejanski Docker backup in obnovitev
v pripravljalnem okolju nista bila izvedena.

Po uspešnem lokalnem preverjanju shrani spremenjeno izvorno kodo v Git.
Nove poti in datoteko backup/retention.mjs prenesi tudi na razvojno vejo po
običajnem postopku združevanja kode. Datotek .env in samih kopij ne dodajaj v Git.
