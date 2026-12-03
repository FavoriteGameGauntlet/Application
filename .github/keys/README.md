# Ключ подписи RPM

Чтобы Fedora могла устанавливать и обновлять RPM-пакет Favorite Game Gauntlet, один раз добавьте открытый ключ проекта. [Скачать ключ](https://raw.githubusercontent.com/FavoriteGameGauntlet/Application/master/.github/keys/fgg-rpm-signing.asc)

Проверьте отпечаток скачанного файла.

```bash
gpg --show-keys --with-fingerprint fgg-rpm-signing.asc
```

Отпечаток ключа проекта — `434D 6D24 A56B BF83 B7F0 A70A 88A6 870E BB76 E8A4`.

Импортируйте ключ, если отпечаток совпадает.

```bash
sudo rpmkeys --import fgg-rpm-signing.asc
```
