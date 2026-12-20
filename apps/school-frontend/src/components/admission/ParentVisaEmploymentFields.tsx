import { z } from 'zod';
import type { Control, FieldValues, Path } from 'react-hook-form';
import { FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  isUaePhone,
  isResidenceVisaNumber,
  normalizeUaePhone,
  normalizeResidenceVisaNumber,
  UAE_PHONE_MESSAGE,
  RESIDENCE_VISA_MESSAGE,
  cleanPhoneInput,
  PHONE_INPUT_MAX_LENGTH,
} from '@/utils/uae';

export type ParentRole = 'father' | 'mother' | 'guardian';

// Residence visa and employer details for one parent/guardian. All optional; checked when filled in.
const optionalText = (max: number) => z.string().max(max, `At most ${max} characters`).optional();
const visaNumber = z.string().optional().refine((v) => !v || isResidenceVisaNumber(v), RESIDENCE_VISA_MESSAGE);
const workPhone = z.string().optional().refine((v) => !v || isUaePhone(v), UAE_PHONE_MESSAGE);

/** Zod fields for the visa/employer details of father, mother and guardian, plus the visa sponsor. */
export const parentVisaEmploymentSchemaFields = {
  fatherVisaNumber: visaNumber,
  fatherVisaExpiry: z.string().optional(),
  fatherEmployerName: optionalText(255),
  fatherJobTitle: optionalText(100),
  fatherWorkPhone: workPhone,
  motherVisaNumber: visaNumber,
  motherVisaExpiry: z.string().optional(),
  motherEmployerName: optionalText(255),
  motherJobTitle: optionalText(100),
  motherWorkPhone: workPhone,
  guardianVisaNumber: visaNumber,
  guardianVisaExpiry: z.string().optional(),
  guardianEmployerName: optionalText(255),
  guardianJobTitle: optionalText(100),
  guardianWorkPhone: workPhone,
  visaSponsor: z.enum(['FATHER', 'MOTHER', 'GUARDIAN']).optional(),
};

type DetailValues = Record<string, string | undefined>;

/** The same details shaped for the profile service's parentInfo (blank fields left out). */
export function parentVisaEmploymentPayload(data: DetailValues) {
  const out: Record<string, string> = {};
  for (const who of ['father', 'mother', 'guardian'] as ParentRole[]) {
    const visa = data[`${who}VisaNumber`];
    const phone = data[`${who}WorkPhone`];
    if (visa) out[`${who}VisaNumber`] = normalizeResidenceVisaNumber(visa) ?? visa;
    if (data[`${who}VisaExpiry`]) out[`${who}VisaExpiry`] = data[`${who}VisaExpiry`]!;
    if (data[`${who}EmployerName`]?.trim()) out[`${who}EmployerName`] = data[`${who}EmployerName`]!.trim();
    if (data[`${who}JobTitle`]?.trim()) out[`${who}JobTitle`] = data[`${who}JobTitle`]!.trim();
    if (phone) out[`${who}WorkPhone`] = normalizeUaePhone(phone) ?? phone;
  }
  if (data.visaSponsor) out.visaSponsor = data.visaSponsor;
  return out;
}

const LABELS: Record<ParentRole, string> = { father: "Father's", mother: "Mother's", guardian: "Guardian's" };

export function ParentVisaEmploymentFields<T extends FieldValues>({ control, who }: { control: Control<T>; who: ParentRole }) {
  const name = (field: string) => `${who}${field}` as Path<T>;
  const label = LABELS[who];
  return (
    <div className="space-y-4 pt-2">
      <h4 className="text-sm font-semibold text-muted-foreground">Residence visa &amp; employment (optional)</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <FormField
          control={control}
          name={name('VisaNumber')}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{label} Residence Visa Number</FormLabel>
              <FormControl>
                <Input placeholder="201/2023/1234567" {...field} value={field.value ?? ''} />
              </FormControl>
              <FormDescription>File number from the visa: emirate code / year / serial</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name={name('VisaExpiry')}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{label} Visa Expiry Date</FormLabel>
              <FormControl>
                <Input type="date" {...field} value={field.value ?? ''} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name={name('EmployerName')}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{label} Employer</FormLabel>
              <FormControl>
                <Input placeholder="Company name" {...field} value={field.value ?? ''} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name={name('JobTitle')}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{label} Job Title</FormLabel>
              <FormControl>
                <Input placeholder="e.g. Engineer" {...field} value={field.value ?? ''} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name={name('WorkPhone')}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{label} Work Phone</FormLabel>
              <FormControl>
                <Input
                  placeholder="02 123 4567"
                  inputMode="tel"
                  maxLength={PHONE_INPUT_MAX_LENGTH}
                  {...field}
                  value={field.value ?? ''}
                  onChange={(e) => field.onChange(cleanPhoneInput(e.target.value))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
}

/** allowNone adds a "None" choice (value NONE), used when editing to clear a stored sponsor. */
export function VisaSponsorField<T extends FieldValues>({ control, allowNone = false }: { control: Control<T>; allowNone?: boolean }) {
  return (
    <FormField
      control={control}
      name={'visaSponsor' as Path<T>}
      render={({ field }) => (
        <FormItem>
          <FormLabel>Student's Visa Sponsor</FormLabel>
          <Select onValueChange={field.onChange} value={field.value}>
            <FormControl>
              <SelectTrigger>
                <SelectValue placeholder="Who sponsors the student's residence visa?" />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              <SelectItem value="FATHER">Father</SelectItem>
              <SelectItem value="MOTHER">Mother</SelectItem>
              <SelectItem value="GUARDIAN">Guardian</SelectItem>
              {allowNone && <SelectItem value="NONE">None</SelectItem>}
            </SelectContent>
          </Select>
          <FormDescription>Leave empty if the student is a UAE national or has no residence visa</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
