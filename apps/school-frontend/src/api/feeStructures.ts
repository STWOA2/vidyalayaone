import httpClient from './httpClient';
import type { FeeStructure, FeeStructureInput } from '@/components/fees/FeeStructureEditor';

// School-service fee structure API, for the signed-in school user's own school.
type ApiError = { response?: { data?: { error?: { message?: string; issues?: { path?: (string | number)[]; message: string }[] } } } };

const errorMessage = (error: unknown, fallback: string) => {
  const data = (error as ApiError)?.response?.data?.error;
  const issue = data?.issues?.[0];
  if (issue) return `${(issue.path ?? []).join('.')}: ${issue.message}`.replace(/^: /, '');
  return data?.message || fallback;
};

export const feeStructuresAPI = {
  list: async (academicYear: string): Promise<FeeStructure[]> => {
    try {
      const res = await httpClient.get('/school/fee-structures', { params: { academicYear } });
      return res.data.data.feeStructures;
    } catch (e) {
      throw new Error(errorMessage(e, 'Could not load fee structures'));
    }
  },
  create: async (input: FeeStructureInput): Promise<FeeStructure> => {
    try {
      const res = await httpClient.post('/school/fee-structures', input);
      return res.data.data.feeStructure;
    } catch (e) {
      throw new Error(errorMessage(e, 'Could not create the fee structure'));
    }
  },
  update: async (id: string, input: FeeStructureInput): Promise<FeeStructure> => {
    try {
      const res = await httpClient.put(`/school/fee-structures/${id}`, input);
      return res.data.data.feeStructure;
    } catch (e) {
      throw new Error(errorMessage(e, 'Could not save the fee structure'));
    }
  },
  remove: async (id: string): Promise<void> => {
    try {
      await httpClient.delete(`/school/fee-structures/${id}`);
    } catch (e) {
      throw new Error(errorMessage(e, 'Could not delete the fee structure'));
    }
  },
};
