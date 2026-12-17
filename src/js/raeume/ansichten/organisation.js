// Ansicht „Organisation“: Nutzung der Räume nach den Einheiten der Personalliste
import {$} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {renderNutzung} from './nutzung.js';

export function renderOrg() {
  $('#nuInhalt').classList.toggle('hidden', !S.personal);
  $('#nuLeer').classList.toggle('hidden', !!S.personal);
  if (S.personal) renderNutzung();
}
