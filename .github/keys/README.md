# Установка на Fedora

Скачайте `FavoriteGameGauntlet_x86_64.rpm` и установите его через DNF. [Последний стабильный выпуск](https://github.com/FavoriteGameGauntlet/Application/releases/latest)

```bash
sudo dnf install ./FavoriteGameGauntlet_x86_64.rpm
```

Пакет подключит источник обновлений и установит открытый ключ. Fedora будет получать новые версии вместе с системными обновлениями. Если DNF попросит подтвердить ключ, сверьте отпечаток с `434D 6D24 A56B BF83 B7F0 A70A 88A6 870E BB76 E8A4`. [Открытый ключ проекта](./fgg-rpm-signing.asc)

## Публикация

В настройках Pages выберите GitHub Actions. Если среда `github-pages` ограничена ветками, разрешите публикацию с тегов `v*` и с `master` для ручного перезапуска. При публикации стабильного выпуска workflow берёт последний стабильный RPM, проверяет его подпись и публикует индекс DNF на Pages.
