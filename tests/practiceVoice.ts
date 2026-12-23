import type { Page } from "@playwright/test";

type Signal = "voices" | "empty" | "ended" | "failure";
type VoiceProbe = {
  signal: (event: Signal) => void;
  state: () => { phrases: [string, number, boolean | undefined][]; cancelled: number };
};

declare global {
  interface Window {
    voiceProbe: VoiceProbe;
  }
}

// No sound card or installed voices needed. Keep the cancelled phrase so
// callers can exercise late events. A remote English voice is always a decoy.
export async function mockVoice(page: Page, withLocalVoice = false) {
  await page.addInitScript(local => {
    class Phrase {
      constructor(readonly text: string) {}
    }
    const voices = [{ lang: "en-US", localService: false }];
    if (local) voices.push({ lang: "en-US", localService: true });
    const history: SpeechSynthesisUtterance[] = [];
    let cancelled = 0;
    const engine = Object.assign(new EventTarget(), {
      getVoices: () => voices,
      speak: (phrase: SpeechSynthesisUtterance) => history.push(phrase),
      cancel: () => { cancelled++; },
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Phrase });
    Object.defineProperty(window, "speechSynthesis", { value: engine });
    window.voiceProbe = {
      signal(event) {
        if (event === "voices") {
          voices.push({ lang: "en-US", localService: true });
          engine.dispatchEvent(new Event("voiceschanged"));
        }
        if (event === "empty") voices.length = 0;
        if (event === "ended") history.at(-1)?.onend?.(new Event("end") as SpeechSynthesisEvent);
        if (event === "failure") history.at(-1)?.onerror?.(new Event("error") as SpeechSynthesisErrorEvent);
      },
      state: () => ({
        phrases: history.map(p => [p.text, p.rate, p.voice?.localService]),
        cancelled,
      }),
    };
  }, withLocalVoice);
}

export const signal = (page: Page, event: Signal) => page.evaluate(name => window.voiceProbe.signal(name), event);
export const voiceState = (page: Page) => page.evaluate(() => window.voiceProbe.state());
