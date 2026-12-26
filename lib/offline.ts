/** supabase-js hands a failed request on as an error without a code. */
export const isOffline = (error: any): boolean => !error?.code && /network|fetch|abort|timed? ?out/i.test(`${error?.name} ${error?.message} ${error?.details}`);
