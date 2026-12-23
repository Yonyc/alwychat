// "Are you sure?" from anywhere: `if (await confirm.ask({ title, text, action, danger: true })) …`.
// Drawn above everything by Overlays.svelte. Back, Escape and a tap outside mean no.

export interface Question {
  title: string;
  /** What happens, in one or two sentences. */
  text?: string;
  /** The button that goes ahead, named after what it does ("Sign out", "Delete"). */
  action: string;
  /** Can't be undone, or affects others: a red button. */
  danger?: boolean;
  /** Another way out ("Security & recovery"): `ask` answers "other". */
  other?: string;
}

class Confirm {
  question = $state<Question | null>(null);
  #answer: ((a: boolean | "other") => void) | null = null;

  /** True = go ahead, false = no, "other" = the third button (compare with `=== true` then). */
  ask(question: Question): Promise<boolean | "other"> {
    this.#answer?.(false);
    this.question = question;
    return new Promise((resolve) => (this.#answer = resolve));
  }

  answer(a: boolean | "other") {
    const done = this.#answer;
    this.#answer = null;
    this.question = null;
    done?.(a);
  }
}

export const confirm = new Confirm();
