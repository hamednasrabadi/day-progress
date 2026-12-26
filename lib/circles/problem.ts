/** Why a circle could not be started, joined or left, in words. The keys are those of supabase/migrations. */
import { errorText, tr } from '../i18n';
import { isOffline } from '../offline';

export function circleProblem(error: any): string {
  switch (error?.message) {
    case 'no_such_circle': return tr('No circle has this code. Check it with the person who sent it.');
    case 'circle_over': return tr('This circle has already ended.');
    case 'circle_full': return tr('This circle is full. It has room for 20 people.');
    case 'too_many_circles': return tr('You are in 20 circles already. Leave one first.');
    case 'wrong_date': return tr('The date on this phone is not right. Correct it and try again.');
  }
  return isOffline(error) ? tr('No connection. Try again when you are online.') : errorText(error, tr('That did not work.'));
}
