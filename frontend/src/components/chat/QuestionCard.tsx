import { useTranslation } from "react-i18next";
import { useState, type FC } from "react";
export const QuestionCard: FC<{ questionId: string; prompt: string; options: string[]; allowFreeText?: boolean; onAnswer: (answer: string) => void }> = ({ prompt, options, allowFreeText = true, onAnswer }) => {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  return <div className="space-y-3 rounded-lg border border-brand/25 bg-brand/5 p-4"><p className="font-medium">{prompt}</p><div className="flex flex-wrap gap-2">{options.map((option) => <button key={option} type="button" className="min-h-11 rounded-md border border-border px-3 py-1.5 transition-colors hover:bg-muted" onClick={() => onAnswer(option)}>{option}</button>)}</div>{allowFreeText && <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (value.trim()) onAnswer(value.trim()); }}><input className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1.5" value={value} onChange={(event) => setValue(event.target.value)} aria-label={t("agent.answerPlaceholder")} placeholder={t("agent.answerPlaceholder")} /><button className="min-h-11 rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground" type="submit">{t("agent.send")}</button></form>}</div>;
};
