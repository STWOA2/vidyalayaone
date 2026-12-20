import * as React from 'react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { cleanPhoneInput, PHONE_INPUT_MAX_LENGTH } from '@/utils/uae';
import { DEFAULT_PHONE_COUNTRY, PHONE_COUNTRIES, joinMobile, splitMobile } from '@/utils/phone';

type InputProps = Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'>;

export interface MobileNumberInputProps extends InputProps {
  /** '+971 50 123 4567' style value ('' when empty); older values without a code are shown under the UAE */
  value?: string;
  onChange: (value: string) => void;
}

/**
 * Country code picker (UAE first, then the Gulf and nearby countries) next to the number box.
 * Use it inside <FormControl>: the id and aria attributes go to the number box.
 */
export const MobileNumberInput = React.forwardRef<HTMLInputElement, MobileNumberInputProps>(
  ({ value, onChange, className, placeholder, disabled, ...inputProps }, ref) => {
    const parsed = splitMobile(value);
    // Kept separately so the picked country survives while the number box is empty
    const [country, setCountry] = React.useState(parsed.country);
    const valueHasCode = /^\s*(\+|00)/.test(value ?? '');

    React.useEffect(() => {
      if (valueHasCode) setCountry(parsed.country);
    }, [valueHasCode, parsed.country]);

    const national = valueHasCode ? parsed.national : (value ?? '');

    return (
      <div className={cn('flex gap-2', className)}>
        <Select
          value={country.code}
          disabled={disabled}
          onValueChange={(code) => {
            const next = PHONE_COUNTRIES.find((c) => c.code === code) ?? DEFAULT_PHONE_COUNTRY;
            setCountry(next);
            onChange(joinMobile(next, national));
          }}
        >
          <SelectTrigger className="w-[118px] shrink-0" aria-label="Country code">
            <SelectValue>
              <span className="flex items-center gap-1.5">
                <span aria-hidden>{country.flag}</span>+{country.code}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {PHONE_COUNTRIES.map((c) => (
              <SelectItem key={c.code} value={c.code}>
                <span className="flex items-center gap-2">
                  <span aria-hidden>{c.flag}</span>
                  <span className="w-12 tabular-nums">+{c.code}</span>
                  <span className="text-muted-foreground">{c.name}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          ref={ref}
          type="tel"
          inputMode="tel"
          maxLength={PHONE_INPUT_MAX_LENGTH}
          placeholder={placeholder ?? country.example}
          disabled={disabled}
          {...inputProps}
          value={national}
          onChange={(e) => {
            const typed = cleanPhoneInput(e.target.value);
            // A number pasted with its own code (+91 ..., 0091 ...) picks that country
            if (/^\s*(\+|00)/.test(typed)) {
              onChange(typed.trim());
              return;
            }
            onChange(joinMobile(country, typed));
          }}
        />
      </div>
    );
  },
);
MobileNumberInput.displayName = 'MobileNumberInput';
