# Navegador local sem o download do Patchright (nota do ambiente)

Use esta nota quando `StealthyFetcher` falhar pedindo `patchright install`, por exemplo em ambientes com rede restrita (o host `cdn.playwright.dev` bloqueado).

## O que funciona

Abra um Chromium já instalado com porta de depuração e conecte pelo `RemoteSession`. Isso renderiza JavaScript normalmente.

```bash
CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome   # ajuste para o seu Chromium
"$CHROME" --headless=new --no-sandbox --disable-gpu \
  --remote-debugging-port=9333 --user-data-dir=/tmp/scrapling-chrome about:blank &
```

```python
from scrapling.fetchers import RemoteSession

with RemoteSession(cdp_url="http://127.0.0.1:9333") as s:
    page = s.fetch("https://example.com", timeout=60000)
    print(page.status, page.css("title::text").get())
```

Encerre o navegador ao terminar (`kill` no processo que você abriu).

## Limitações

- É um Chromium comum, **sem os patches anti-detecção do Patchright**. Sites com proteção anti-bot forte podem bloquear.
- `StealthyFetcher.fetch(..., cdp_url=...)` não funciona: `cdp_url` exige `RemoteSession` ou `AsyncRemoteSession`.
- Nomes de classe na versão 0.5.4: `Fetcher`, `FetcherSession`, `StealthyFetcher`, `StealthySession`, `RemoteSession` e as variantes `Async*`. `DynamicFetcher` e `BrowserFetcher` não existem.
- Hosts de CDN bloqueados pela rede (por exemplo `cdn.jsdelivr.net`) podem deixar a página carregada de forma incompleta.
- Raspe apenas sites que você pode acessar e respeitando os termos de cada site.
