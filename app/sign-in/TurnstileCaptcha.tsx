"use client";

import { useEffect, useRef } from "react";

type TurnstileClient = {
  render: (element: HTMLElement, options: {
    sitekey: string;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
  }) => string;
  remove: (id: string) => void;
};
type TurnstileWindow = Window & { turnstile?: TurnstileClient };

export function TurnstileCaptcha({
  siteKey,
  onToken,
}: {
  siteKey: string;
  onToken: (token: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  useEffect(() => { callback.current = onToken; }, [onToken]);

  useEffect(() => {
    let cancelled = false;
    let widgetId: string | null = null;
    const browser = window as TurnstileWindow;
    const mount = () => {
      if (cancelled || !root.current || !browser.turnstile || widgetId) return;
      widgetId = browser.turnstile.render(root.current, {
        sitekey: siteKey,
        callback: token => callback.current(token),
        "expired-callback": () => callback.current(""),
        "error-callback": () => callback.current(""),
      });
    };

    let script = document.querySelector<HTMLScriptElement>('script[data-mnqb-turnstile="true"]');
    if (!script) {
      script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.mnqbTurnstile = "true";
      document.head.appendChild(script);
    }
    script.addEventListener("load", mount);
    mount();
    return () => {
      cancelled = true;
      script?.removeEventListener("load", mount);
      if (widgetId && browser.turnstile) browser.turnstile.remove(widgetId);
      callback.current("");
    };
  }, [siteKey]);

  return <div ref={root} aria-label="Human verification" />;
}
