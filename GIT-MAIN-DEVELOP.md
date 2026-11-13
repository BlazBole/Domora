# Domora – main, develop in GitHub

Velja za lokalno strukturo glavne mape Domora z aplikacijama Domora-live in
Domora. Lokalni Git že obstaja; ponovno inicializiranje ni potrebno.

| Mapa | Git veja | Ukaz za okolje |
|---|---|---|
| Domora-live | main | prod |
| Domora | develop | razvoj |

## Prva priprava

Vsebino ZIP-a razširi neposredno v mapo Domora-live in od tam izvedi:

```powershell
node scripts/prepare-github.mjs
```

Skripta preveri, da sta mapi del istega repozitorija, preveri oznaki okolij in
izključevanje .env, priponk in kopij. Zavrne prepoznane zasebne datoteke v
indeksu ali zgodovini. To preverjanje imen ni splošni pregled skrivnosti v
vsebini kode. Preimenuje veji prod v main in razvoj v develop, prilagodi
preverjanje vej v skriptah, filtre GitHub Actions in pričakovanja testov ter
nastavi origin na https://github.com/BlazBole/Domora.git. Obstoječega drugačnega
origina ne prepisuje. Ne spreminja baz, .env ali backupov. Ne izvaja commita,
push-a ali produkcijske namestitve. Ponovni zagon skripte je dovoljen.

Če sta oba izpisa vej pravilna, shrani trenutno razvojno delo:

```powershell
cd C:\Users\blazb\Documents\LocalProjects\Domora\Domora
git status --short
git add .
git diff --cached --stat
git commit -m "Prepare develop environment and local fixes"
```

Preglej seznam datotek pred commitom. .env, .domora-instance.json, kopije,
priponke in node_modules ne sodijo v Git. Skripta preveri njihovo izključevanje.
Če Git sporoči, da ni sprememb za commit, nadaljuj.

Nato shrani produkcijske popravke (vključno z novimi dnevnimi kopijami):

```powershell
cd ..\Domora-live
git status --short
git add .
git diff --cached --stat
git commit -m "Prepare main environment and production backups"
```

V razvoj prenesi tudi produkcijske popravke:

```powershell
cd ..\Domora
git merge --no-ff main -m "Sync production fixes into develop"
```

Če se pojavi konflikt, ne nadaljuj s pushom; ohrani vse datoteke in pošlji izpis.
Konflikt ne izbriše podatkov ali kopij. Po uspešni združitvi lahko ponovno
preveriš razvoj z `node scripts/runtime.mjs razvoj check`.

Push obeh vej izvedi šele po uspešnih prejšnjih korakih:

```powershell
git push -u origin develop
cd ..\Domora-live
git push -u origin main
```

Ob pozivu uporabi običajno prijavo v GitHub prek Git Credential Managerja.
Če oddaljeni main že vsebuje začetni README ali drugo zgodovino in Git push
zavrne, ne uporabi --force; treba je uskladiti obstoječo oddaljeno zgodovino.
Na GitHubu naj bo privzeta veja main. Morebitne stare oddaljene veje se s tem
ne brišejo.

## Nadaljnje delo

Spremembe delaj v notranji mapi Domora na veji develop, jih testiraj in commitaj.
Za objavo testirane spremembe v lokalno produkcijo iz Domora-live uporabi:

```powershell
node scripts/promote.mjs
git push origin main
git push origin develop
```

Promote zahteva čisti delovni drevesi, preveri razvoj, združi njegov preverjeni
commit v main ter naredi produkcijsko kopijo in namestitev. Sama Git ukaza merge
ali push ne zgradita Docker slike in ne izvedeta migracij na laptopu. GitHub
Actions preverja kodo; ne namešča je samodejno na tvoj računalnik.

Ukazi za okolji ostajajo nespremenjeni:

```powershell
node scripts/runtime.mjs prod start
node scripts/runtime.mjs prod deploy
node scripts/runtime.mjs razvoj start
node scripts/runtime.mjs razvoj check
```

Backupi ostanejo samo za produkcijo, v glavni mapi backups/domora-live. Podatki
in skrivnosti se z združevanjem ali pushom ne prenašajo.

Ta navodila glede imen vej nadomestijo stara imena v OKOLJI-IN-GIT.md.

## Preverjanje priprave

Preverjeni so preimenovanje povezanih delovnih dreves, ponovljivost sprememb
skript, filtri CI, ohranitev lokalnih sprememb in .env ter zavrnitev drugačnega
origina in prepoznanih zasebnih datotek v stari zgodovini. Dejanska GitHub
prijava in push se izvedeta na tvojem računalniku.
