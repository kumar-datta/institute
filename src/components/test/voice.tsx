"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, Square } from "lucide-react";

/**
 * Voice typing with the browser's own speech recognition. The site never
 * records, keeps or uploads sound. It only receives the words.
 */

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionResults) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
interface RecognitionResults {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
type RecognitionClass = new () => Recognition;

const recognitionClass = () => {
  const w = window as unknown as Record<string, RecognitionClass | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** Null until the page runs in the browser. */
export function useVoiceSupported(): boolean | null {
  return useSyncExternalStore(
    () => () => {},
    () => Boolean(recognitionClass()),
    () => null
  );
}

export const VOICE_LANGUAGES = { "en-IN": "English", "te-IN": "Telugu", "hi-IN": "Hindi" };
export type VoiceLanguage = keyof typeof VOICE_LANGUAGES;

export function languageFor(subject: string): VoiceLanguage {
  return /telugu/i.test(subject) ? "te-IN" : /hindi/i.test(subject) ? "hi-IN" : "en-IN";
}

/** True only when no permission question would appear, as that would end a test. */
async function microphoneAllowed(): Promise<boolean> {
  try {
    const { state } = await navigator.permissions.query({ name: "microphone" as PermissionName });
    return state === "granted";
  } catch {
    return false;
  }
}

const NOT_ALLOWED =
  "The microphone is not allowed, so please type your answer. For your next test, press Allow microphone on the rules page before Start.";
const ERRORS: Record<string, string> = {
  "not-allowed": NOT_ALLOWED,
  "service-not-allowed": NOT_ALLOWED,
  "audio-capture": "No microphone was found. Please type your answer.",
  "no-speech": "Nothing was heard. Press the microphone to try again.",
  network: "Voice typing could not reach the internet. Try again, or type your answer.",
  "language-not-supported": "This browser cannot hear this language. Please type your answer.",
};
const STOPPED = "Voice typing stopped. Press the microphone to try again, or type your answer.";
/** A session that ends sooner than this is failing, so it is not started again. */
const SHORTEST_SESSION_MS = 1000;

export interface Voice {
  /** The question being answered by voice, if any. */
  questionId: string | null;
  /** Words heard but not final yet. */
  hearing: string;
  problem: { questionId: string; text: string } | null;
  start: (questionId: string, language: VoiceLanguage) => void;
  stop: () => void;
  /** Keeps the words heard so far and ends at once. */
  finish: () => void;
}

/** Only one answer listens at a time. New words are given to onWords. */
export function useVoice(onWords: (questionId: string, words: string) => void): Voice {
  const [questionId, setQuestionId] = useState<string | null>(null);
  const [hearing, setHearing] = useState("");
  const [problem, setProblem] = useState<Voice["problem"]>(null);
  const current = useRef<{ stop: () => void; finish: () => void } | null>(null);
  // Goes up when a request to listen is replaced or cancelled.
  const request = useRef(0);
  const give = useRef(onWords);
  useEffect(() => {
    give.current = onWords;
  });

  const finish = useCallback(() => {
    request.current += 1;
    current.current?.finish();
  }, []);

  const start = useCallback(
    async (id: string, language: VoiceLanguage) => {
      finish();
      setProblem(null);
      const mine = request.current;
      const allowed = await microphoneAllowed();
      if (mine !== request.current) return;
      const Recogniser = recognitionClass();
      if (!Recogniser) return;
      if (!allowed) return setProblem({ questionId: id, text: NOT_ALLOWED });

      const recognition = new Recogniser();
      recognition.lang = language;
      recognition.continuous = true;
      recognition.interimResults = true;
      let wanted = true;
      let ended = false;
      let pending = "";
      let startedAt = 0;

      const close = (text?: string) => {
        if (ended) return;
        ended = true;
        if (current.current === session) current.current = null;
        setQuestionId((q) => (q === id ? null : q));
        setHearing("");
        if (text) setProblem({ questionId: id, text });
      };
      const begin = () => {
        startedAt = performance.now();
        try {
          recognition.start();
        } catch {
          close(STOPPED);
        }
      };
      const session = {
        stop: () => {
          wanted = false;
          setQuestionId(null);
          // The browser still sends the last words after this.
          recognition.stop();
        },
        finish: () => {
          if (ended) return;
          if (pending) give.current(id, pending);
          pending = "";
          close();
          recognition.abort();
        },
      };

      recognition.onresult = (e) => {
        if (ended) return;
        pending = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const words = e.results[i][0].transcript.trim();
          if (e.results[i].isFinal) {
            if (words) give.current(id, words);
          } else {
            pending = `${pending} ${words}`.trim();
          }
        }
        setHearing(pending);
      };
      recognition.onerror = (e) => {
        if (e.error === "aborted" && !wanted) return;
        if (pending) give.current(id, pending);
        pending = "";
        close(ERRORS[e.error] ?? STOPPED);
      };
      recognition.onend = () => {
        if (ended) return;
        // Browsers end long sessions by themselves.
        if (wanted && performance.now() - startedAt > SHORTEST_SESSION_MS) return begin();
        close(wanted ? STOPPED : undefined);
      };
      current.current = session;
      setQuestionId(id);
      begin();
    },
    [finish]
  );

  const stop = useCallback(() => {
    request.current += 1;
    current.current?.stop();
  }, []);

  // Leaving the page turns the microphone off.
  useEffect(() => finish, [finish]);

  return { questionId, hearing, problem, start, stop, finish };
}

export function VoiceControls({
  voice,
  questionId,
  language,
  onLanguage,
}: {
  voice: Voice;
  questionId: string;
  language: VoiceLanguage;
  onLanguage: (language: VoiceLanguage) => void;
}) {
  const supported = useVoiceSupported();
  if (supported === null) return null;
  if (!supported) {
    return (
      <p className="mt-2 text-sm text-slate-600">
        Voice typing is not available in this browser. Please type your answer.
      </p>
    );
  }
  const listening = voice.questionId === questionId;
  return (
    <div className="mt-2 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={listening}
          aria-label={listening ? "Stop listening" : "Speak your answer"}
          title={listening ? "Stop listening" : "Speak your answer"}
          onClick={() => (listening ? voice.stop() : voice.start(questionId, language))}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-full border ${
            listening
              ? "border-red-700 bg-red-700 text-white"
              : "border-navy-600 bg-white text-navy-700 hover:bg-navy-50"
          }`}
        >
          {listening ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
        </button>
        <label className="flex items-center gap-2">
          Speak in
          <select
            value={language}
            disabled={voice.questionId !== null}
            onChange={(e) => onLanguage(e.target.value as VoiceLanguage)}
            className="rounded-control border border-slate-400 bg-white px-2 py-1.5 disabled:bg-slate-100"
          >
            {Object.entries(VOICE_LANGUAGES).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <span role="status" className="font-semibold text-red-700">
          {listening && "Listening"}
        </span>
      </div>
      {listening && voice.hearing && (
        <p className="mt-2 break-words italic text-slate-600">{voice.hearing}</p>
      )}
      {voice.problem?.questionId === questionId && (
        <p role="alert" className="mt-2 text-amber-900">
          {voice.problem.text}
        </p>
      )}
    </div>
  );
}

/** Asks for the microphone on the rules page, where a browser question cannot end a test. */
export function VoicePermission() {
  const supported = useVoiceSupported();
  const [state, setState] = useState<"unknown" | "asking" | "granted" | "refused">("unknown");

  useEffect(() => {
    let here = true;
    microphoneAllowed().then((ok) => here && ok && setState("granted"));
    return () => {
      here = false;
    };
  }, []);

  async function ask() {
    setState("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Only the permission is needed. Nothing is listened to here.
      stream.getTracks().forEach((track) => track.stop());
      setState((await microphoneAllowed()) ? "granted" : "refused");
    } catch {
      setState("refused");
    }
  }

  if (supported === null) return null;
  return (
    <section className="rounded-control border border-slate-300 bg-slate-50 p-4 text-sm text-slate-700">
      <h2 className="text-base font-semibold text-navy-800">Speak your answers (optional)</h2>
      {supported ? (
        <>
          <p className="mt-1">
            A microphone button beside each answer turns your speech into text. Check the words
            before you submit. This site does not record or keep your voice. Your browser may send
            it to its own provider to turn it into text. Chrome uses Google.
          </p>
          <div aria-live="polite" className="mt-3">
            {state === "granted" ? (
              <p className="font-semibold text-emerald-800">The microphone is allowed.</p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={ask}
                  disabled={state === "asking"}
                  className="inline-flex items-center gap-2 rounded-control border border-slate-400 bg-white px-3 py-2 font-semibold text-navy-700 hover:bg-navy-50 disabled:opacity-60"
                >
                  <Mic className="h-4 w-4" />
                  {state === "asking" ? "Waiting for your answer..." : "Allow microphone"}
                </button>
                <p className="mt-2">
                  {state === "refused"
                    ? "The microphone is not allowed. You can still type. To allow it, open the site settings beside the web address, then press the button again."
                    : "Do this before Start. It cannot be allowed during the test."}
                </p>
              </>
            )}
          </div>
        </>
      ) : (
        <p className="mt-1">
          Voice typing is not available in this browser. You can type your answers. Chrome and Edge
          have it.
        </p>
      )}
    </section>
  );
}
