"use client";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { usePathname } from "next/navigation";
import { showQuestionsWith, type Answer, type Question } from "@/lib/sign-in/ask";
import type { SignInSheetProps } from "./SignInSheet";

interface Shown {
  question: Question;
  Sheet: ComponentType<SignInSheetProps>;
}

/** Shows the sign-in question on any page. The question's code is loaded when the first one is needed. */
export function SignInHost() {
  const [shown, setShown] = useState<Shown | null>(null);
  const current = useRef<Question | null>(null);

  const finish = useCallback((answer: Answer) => {
    current.current?.answer(answer);
    current.current = null;
    setShown(null);
  }, []);

  useEffect(
    () =>
      showQuestionsWith((question) => {
        current.current = question;
        import("./SignInSheet").then(
          ({ SignInSheet }) => {
            if (current.current === question) setShown({ question, Sheet: SignInSheet });
          },
          () => {
            if (current.current === question) finish("unavailable");
          }
        );
      }),
    [finish]
  );

  // Leaving the page (also with the phone's back button) drops the question and the action behind it.
  const pathname = usePathname();
  useEffect(() => () => finish("gone"), [pathname, finish]);

  return shown && <shown.Sheet question={shown.question} onAnswer={finish} />;
}
