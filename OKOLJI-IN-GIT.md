# Domora 1.2 – produkcija in razvoj

## Kaj dobiš

| | Produkcija | Razvoj |
|---|---|---|
| Mapa | `Domora` – obstoječa | `Domora-razvoj` – nova sosednja mapa |
| Git veja | `prod` | `razvoj` |
| Docker projekt | `domora` | `domora-razvoj` |
| Običajni naslov | http://localhost:4387 | http://localhost:4388 |
| Baza | `domora`, stari produkcijski volumen | `domora_dev`, svoj nov volumen |
| Priponke | produkcijski volumen | ločen razvojni volumen |
| E-pošta | tvoj SMTP | testni Mailpit, običajno http://localhost:4389 |
| Dnevne kopije | da, mapa `Domora/backups` | izključene |

Porti 3000, 3001 in 3002 se ne uporabljajo. Ob pripravi se preveri prost port; dejanski naslov vedno piše v `.env`. Če je port že zaseden, se izbere drug. Razvoj in produkcija imata različna gesla baze, prijavne skrivnosti in imena sejnih piškotkov.

Dve mapi sta **Git worktree** istega repozitorija. Veji sta različni, izvorna zgodovina je skupna. Podatki niso del Git-a in se ob merge/push ne prenašajo. Produkcija uporablja zgrajeno sliko; razvoj spremlja spremembe kode z osveževanjem.

## Prva priprava iz tvoje obstoječe Domore

1. V stari mapi ustavi `app` in `backup`:

```powershell
docker compose stop app backup
```

2. Kopiraj vsebino novega ZIP-a v **obstoječo** mapo `Domora`. Prepiši kodo, ohrani `.env`, `backups` in Docker volumne. Ne prekopiraj produkcijske `.env` v razvoj.
3. Potrebuješ Git for Windows, Docker Desktop in Node.js 24. Preveri:

```powershell
git --version
node --version
```

Če Git še nima tvoje identitete, jo nastavi s svojima dejanskima podatkoma:

```powershell
git config --global user.name "Tvoje ime"
git config --global user.email "Tvoj GitHub ali GitHub noreply naslov"
```

4. V mapi **Domora** izvedi:

```powershell
node scripts/setup-worktrees.mjs
```

Skripta pripravi vejo `prod`, commita izvorne datoteke in ustvari vejo ter mapo `Domora-razvoj`. Obstoječa produkcijska gesla in SMTP ostanejo enaki. Razvoj dobi novo `.env` in svoje skrivnosti. `.env`, priponke, kopije in lokalne oznake okolja so izključeni iz Git-a. Skripta ne prepisuje obstoječe tuje mape `Domora-razvoj`.

Če imaš obstoječo zgodovino na `main` ali drugi običajni veji in `prod` še ne obstaja, skripta iz trenutnega stanja ustvari `prod` in zgodovino ohrani. Če `prod` že obstaja, izberi njeno produkcijsko delovno drevo. Priprava iz razvojne veje ali detached HEAD se zavrne.

## Zahtevano čiščenje podatkov za pravo produkcijo

To izvedi **enkrat**, v mapi **Domora** na veji **prod**:

```powershell
node scripts/runtime.mjs prod reset --confirm
```

Ukaz najprej izdela varnostno kopijo trenutne baze in dokumentov, nato izbriše **vse aplikacijske podatke produkcije**, vključno s prijavnimi računi, člani, stroški, prihodki, postavkami, predlogami in priponkami. Struktura baze in migracije ostanejo. Stare kopije ostanejo v `backups`; če želiš odstraniti tudi njihove kopije osebnih podatkov, je to ločeno dejanje.

Če varnostna kopija odpove, se čiščenje ne začne. Razvojna baza ni cilj tega ukaza. Brisanje je dovoljeno samo za produkcijsko oznako, pričakovano bazo `domora` in produkcijski volumen. Skripta zahteva vejo `prod` in preveri `.env`.

Po koncu odpri produkcijski naslov ter se registriraj s pravim računom. Dosedanje prijave po čiščenju ni več. Staro kopijo lahko uporabiš za obnovitev predhodnega stanja.

**Podatki na tvojem laptopu niso izbrisani s prenosom ZIP-a. Izbriše jih zgornji ukaz, ko ga lokalno izvedeš.**

## Zagon obeh aplikacij

V terminalu mape **Domora**:

```powershell
node scripts/runtime.mjs prod start
```

V drugem oknu VS Code odpri **Domora-razvoj** in izvedi:

```powershell
node scripts/runtime.mjs razvoj start
```

Prvi razvojni zagon traja dlje zaradi namestitve paketov. Za VS Code IntelliSense lahko po želji v razvojni mapi izvedeš še `npm ci` in `npm run db:generate`; za spremembe baze vseeno uporabljaj razvojni migracijski ukaz v Dockerju. Razvoj ima lastno prazno bazo; registriraj testni račun s poljubnim veljavnim testnim naslovom, npr. `razvoj@example.test`. MFA kodo najdeš v testnem predalu na naslovu `DEV_MAIL_URL` iz razvojne `.env` (običajno http://localhost:4389). E-pošta iz razvoja ne gre do pravega ponudnika.

Razvoj je v vmesniku označen **RAZVOJ**. Na Docker Desktop vidiš projekta `domora` in `domora-razvoj`. Pri običajnem delu uporabljaj priložene skripte; same izberejo pravi Compose projekt in datoteko. Starega `compose.dev.yaml` ne potrebuješ.

Za ustavitev uporabi `node scripts/runtime.mjs prod stop` oziroma `node scripts/runtime.mjs razvoj stop` v ustrezni mapi. Ustavitev enega okolja ne ustavi drugega.

## Vsakdanji potek sprememb

1. Kodo spreminjaj v **Domora-razvoj**. Uporabniški vmesnik se osvežuje. Po spremembi paketov ali Docker konfiguracije znova izvedi razvojni `start`.
2. Če spreminjaš `prisma/schema.prisma`, ustvari migracijo samo v razvoju:

```powershell
node scripts/runtime.mjs razvoj migrate --name opis_spremembe
```

Ukaz uporablja razvojno bazo, zapiše migracijo in znova zažene razvojno aplikacijo z novim Prisma odjemalcem. Če Prisma zaradi razvojnega odstopanja zahteva reset, to velja za razvojno bazo. Obstoječih izvedenih migracij ne spreminjaj. Nova datoteka migracije pride v Git, podatki baze ne.
3. Preveri aplikacijo in izvedi:

```powershell
node scripts/runtime.mjs razvoj check
git status
git add src prisma scripts package.json package-lock.json
git commit -m "Opis spremembe"
git push origin razvoj
```

V `git add` dodaj samo dejansko spremenjene izvorne poti. Ne dodajaj `.env`, podatkovnih map ali varnostnih kopij. Testni container uporablja svoje pakete in build predpomnilnik, tako da ne briše paketov tekoči razvojni aplikaciji.

4. Ko so spremembe pripravljene, v mapi **Domora** izvedi:

```powershell
node scripts/promote.mjs
git push origin prod
```

Skripta preveri čisti delovni drevesi, ponovno izvede teste razvoja, združi `razvoj` v `prod`, izdela produkcijsko kopijo, zgradi novo sliko in izvede migracije. Če testi ali merge odpovejo, se namestitev ne nadaljuje. Če namestitev odpove po merge-u, koda ostane združena; odpravi napako in ponovno izvedi `node scripts/runtime.mjs prod deploy`. Produkcijskih podatkov ne briši.

Ročno lahko namesto skripte v produkcijski mapi izvedeš `git merge --no-ff razvoj`, nato `node scripts/runtime.mjs prod deploy`. Za običajno namestitev nikoli ne uporabljaš ukaza `reset`.

## GitHub

GitHub repozitorij še ni ustvarjen ali povezan: ZIP nima dostopa do tvojega GitHub računa in URL repozitorija še ni podan. Na GitHub ustvari **prazen zaseben repozitorij** brez samodejnega README, licence ali `.gitignore`. Nato v mapi Domora, s svojim dejanskim URL:

```powershell
git remote add origin https://github.com/TVOJ-RACUN/Domora.git
git push -u origin prod
git push -u origin razvoj
```

Pri prvem pushu uporabi običajno GitHub prijavo oziroma Git Credential Manager. Gesel ali tokenov ne zapisuj v datoteke projekta ali remote URL. Na GitHub nastavi privzeto vejo `prod` in po želji zaščito veje z obveznimi preverjanji. Druga mapa istega repozitorija uporablja isti `origin`.

Lahko uporabiš tudi GitHub Pull Request iz `razvoj` v `prod`. Po merge-u na GitHub v produkcijski mapi uporabi `git pull --ff-only origin prod`, nato `node scripts/runtime.mjs prod deploy`. Ne uporabljaj hkrati lokalnega merge-a in oddaljenega PR merge-a za isto spremembo. Razvojno vejo po potrebi uskladi z `git merge prod`, ko sta delovni drevesi čisti.

Priložen GitHub Actions preveri obe veji: TypeScript, teste, integracijo, build in zagon Docker okolja. Docker preizkus uporablja samo prazne začasne runnerje. GitHub Actions ne namešča ničesar samodejno na tvoj laptop.

## Kopije samo na produkciji

Produkcija naredi kopijo ob zagonu storitve in nato vsakih 24 ur delovanja. Ostane zadnjih 30 uspešnih arhivov v **Domora/backups**. Če je laptop ugasnjen ali Docker ne deluje, takrat kopiranje ne teče; ob naslednjem zagonu se kopiranje znova izvede. Kopije so lokalne, zato občasno kopiraj arhiv še na drug varen disk.

Ročna produkcijska kopija:

```powershell
node scripts/backup.mjs
```

Razvoj nima storitve `backup`, samodejnih kopij ali skupnega nosilca s produkcijo. Merge prenaša samo kodo. Produkcijska `.env` se ohrani, razvojna prav tako.

Obnova **prepiše produkcijo** in pred tem naredi kopijo njenega trenutnega stanja:

```powershell
node scripts/restore.mjs backups/DEJANSKO-IME-KOPIJE.tar.gz --confirm
```

Ne izvajaj `docker compose down -v` za običajno ustavljanje. To izbriše podatkovne volumne.

## Omejitve preverjanja

Ločitev konfiguracij, Git delovni drevesi, zaščite destruktivnega ukaza, SQL čiščenje, prijava in poslovne funkcije imajo avtomatske teste. V pripravljalnem okolju ni Docker daemona ali dostopa do tvojega laptopa/GitHub računa; dejanski Windows Docker zagon, čiščenje tvoje baze in GitHub push se izvedejo pri tebi. Priloženi CI Docker preizkus bo izveden po pushu, če imaš GitHub Actions omogočen.
