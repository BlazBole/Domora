# Domora 1.2

Dve ločeni lokalni aplikaciji: **Domora** za produkcijo in **Domora-razvoj** za razvoj. Lastni bazi, priponke, skrivnosti in seje. Dnevne kopije samo na produkciji. Veji `prod` in `razvoj` v dveh Git delovnih drevesih.

**Začni tukaj: [OKOLJI-IN-GIT.md](OKOLJI-IN-GIT.md).**

Za obstoječo namestitev: ohrani `.env` in `backups`, kopiraj novo kodo, nastavi Git identiteto ter izvedi:

```powershell
node scripts/setup-worktrees.mjs
```

Zahtevano enkratno čiščenje produkcijskih podatkov (najprej varnostna kopija):

```powershell
node scripts/runtime.mjs prod reset --confirm
```

To izbriše tudi produkcijske prijavne račune in priponke, ohrani migracije ter kopije. Nato registriraj pravi račun. Podatki se ne izbrišejo s samim prenosom tega ZIP-a.

Običajni zagon: `node scripts/runtime.mjs prod start` v mapi Domora in `node scripts/runtime.mjs razvoj start` v mapi Domora-razvoj.

Običajna pot: razvoj → testi → commit → merge v prod → produkcijska kopija in deploy. Za to je pripravljen `scripts/promote.mjs`. GitHub URL dodaš po navodilih; repozitorij ni samodejno ustvarjen na tvojem računu.

Poslovne funkcije: [NAVODILA.md](NAVODILA.md). Ne briši Docker volumnov za običajno ustavljanje. Ne deli `.env`.
