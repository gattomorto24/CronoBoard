import { useLayoutEffect, useRef, type Ref, type TextareaHTMLAttributes } from 'react';

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & {
  value: string;
  onValue: (value: string) => void;
  inputRef?: Ref<HTMLTextAreaElement>;
};

const SUPPORTS_FIELD_SIZING = globalThis.CSS?.supports?.('field-sizing', 'content') ?? false;

/** A textarea exactly as tall as its text. */
export function AutoTextarea({ value, onValue, inputRef, ...rest }: Props) {
  const own = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    if (SUPPORTS_FIELD_SIZING || !own.current) return;
    own.current.style.height = '0';
    own.current.style.height = `${own.current.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={(node) => {
        own.current = node;
        if (typeof inputRef === 'function') inputRef(node);
        else if (inputRef) inputRef.current = node;
      }}
      rows={1}
      value={value}
      onChange={(e) => onValue(e.target.value)}
      {...rest}
    />
  );
}
