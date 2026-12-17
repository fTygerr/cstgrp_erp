// Ayudas para mostrar lo que mandan los relojes checadores en Asistencia.
// Ids de incidences en la base: 1 ✔, 4 FALTA, 9 PERMISO, 10 RETARDO.
export const INC = { OK: '1', FALTA: '4', PERMISO: '9', RETARDO: '10' };
export const FULL_DAY = 570;

export type ClockPunch = {
	time: string;
	clock: string;
	method: string;
	manual: boolean;
	reason: string | null;
};
export type ClockSuggestion = { code: string; minutes?: number; review: boolean } | null;
export type ClockDay = {
	date: string;
	punches: ClockPunch[];
	shift?: string;
	suggestion: ClockSuggestion;
};

export function suggestionLabel(s: ClockSuggestion): string {
	if (!s) return '';
	switch (s.code) {
		case 'OK':
			return '✔';
		case 'RETARDO':
			return `RETARDO ${s.minutes}m`;
		case 'FALTA':
			return 'FALTA';
		case 'SIN_SALIDA':
			return 'SIN SALIDA';
		case 'SALIDA_ANTICIPADA':
			return `SALIÓ ${s.minutes}m ANTES`;
		case 'EN_TURNO':
			return 'En turno';
	}
	return s.code;
}

// Incidencia + minutos que se guardarían en Asistencia si RH acepta la propuesta.
export function suggestionTarget(s: ClockSuggestion): { incidence: string; hours: number } | null {
	if (!s) return null;
	if (s.code === 'OK') return { incidence: INC.OK, hours: FULL_DAY };
	if (s.code === 'RETARDO') return { incidence: INC.RETARDO, hours: FULL_DAY - (s.minutes || 0) };
	if (s.code === 'FALTA') return { incidence: INC.FALTA, hours: 0 };
	if (s.code === 'SALIDA_ANTICIPADA')
		return { incidence: INC.PERMISO, hours: FULL_DAY - (s.minutes || 0) };
	return null; // SIN_SALIDA / EN_TURNO: no hay nada que proponer
}

// ¿Lo que está capturado hoy en Asistencia ya coincide con lo que dice el reloj?
export function isPending(s: ClockSuggestion, incidence: any, hours: any): boolean {
	if (!s || s.code === 'EN_TURNO') return false;
	const inc = incidence === null || incidence === undefined ? '' : String(incidence);
	if (s.code === 'SIN_SALIDA') return inc === '' || inc === INC.OK;
	// FALTA del reloj, pero RH ya puso otra causa (vacaciones, incapacidad, PCS…): ya revisado
	if (s.code === 'FALTA' && inc !== '' && inc !== INC.OK) return false;
	const t = suggestionTarget(s);
	if (!t) return false;
	if (inc !== t.incidence) return true;
	return t.incidence === INC.RETARDO || t.incidence === INC.PERMISO
		? Number(hours) !== t.hours
		: false;
}

export function chipClass(s: ClockSuggestion): string {
	if (!s) return '';
	if (s.code === 'OK') return 'bg-green-100 text-green-800';
	if (s.code === 'RETARDO') return 'bg-amber-100 text-amber-900';
	if (s.code === 'FALTA') return 'bg-red-100 text-red-800';
	if (s.code === 'EN_TURNO') return 'bg-muted text-foreground';
	return 'bg-orange-100 text-orange-900';
}
