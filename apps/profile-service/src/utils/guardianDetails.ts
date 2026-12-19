// Maps a parent/guardian's residence visa and employer fields from parentInfo (fatherVisaNumber, ...) onto
// Guardian columns. Fields that were not sent stay undefined, so an update leaves them unchanged;
// null (an update that cleared the field) clears the column.
export type GuardianRole = 'father' | 'mother' | 'guardian';

type ParentInfoDetails = Partial<Record<`${GuardianRole}${'VisaNumber' | 'VisaExpiry' | 'EmployerName' | 'JobTitle' | 'WorkPhone'}`, string | null>> & {
  visaSponsor?: 'FATHER' | 'MOTHER' | 'GUARDIAN' | 'NONE';
};

export function guardianDetails(info: ParentInfoDetails, who: GuardianRole) {
  const expiry = info[`${who}VisaExpiry`];
  return {
    residenceVisaNumber: info[`${who}VisaNumber`],
    residenceVisaExpiry: expiry ? new Date(expiry) : expiry === null ? null : undefined,
    employerName: info[`${who}EmployerName`],
    jobTitle: info[`${who}JobTitle`],
    workPhone: info[`${who}WorkPhone`],
  };
}

export const isVisaSponsor = (info: ParentInfoDetails, who: GuardianRole) => info.visaSponsor === who.toUpperCase();
