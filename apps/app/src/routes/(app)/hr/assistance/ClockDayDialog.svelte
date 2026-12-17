<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import api from '$lib/utils/server';
	import { showError, showSuccess } from '$lib/utils/showToast';
	import { refetch } from '$lib/utils/query';
	import {
		chipClass,
		suggestionLabel,
		suggestionTarget,
		INC,
		FULL_DAY,
		type ClockDay
	} from './clocks';

	interface Props {
		open: boolean;
		noEmpleado: string;
		name: string;
		day: ClockDay | undefined;
		canEdit: boolean;
		// guarda en Asistencia (incidencia + minutos trabajados)
		onApply: (incidence: string, hours: number) => Promise<void> | void;
	}
	let { open = $bindable(), noEmpleado, name, day, canEdit, onApply }: Props = $props();

	let time = $state('16:30');
	let reason = $state('');
	let saving = $state(false);

	let target = $derived(suggestionTarget(day?.suggestion ?? null));
	let dateLabel = $derived(
		day
			? new Date(day.date + 'T12:00:00').toLocaleDateString('es-MX', {
					weekday: 'long',
					day: 'numeric',
					month: 'long'
				})
			: ''
	);

	async function apply(incidence: string, hours: number) {
		await onApply(incidence, hours);
		open = false;
	}

	async function addManual() {
		if (!day) return;
		saving = true;
		try {
			await api.post('/clocks/manual', {
				noEmpleado: Number(noEmpleado),
				date: day.date,
				time,
				reason
			});
			showSuccess('Checada agregada');
			reason = '';
			refetch(['clock-week']);
		} catch (err: any) {
			showError(err);
		}
		saving = false;
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{name}</Dialog.Title>
			<p class="text-sm text-muted-foreground">
				{noEmpleado} · <span class="capitalize">{dateLabel}</span>
			</p>
		</Dialog.Header>
		<Dialog.Body>
			<div class="flex flex-col gap-5">
				<section class="flex flex-col gap-2">
					<h3 class="text-xs font-medium uppercase tracking-wide text-muted-foreground">
						Checadas del reloj
					</h3>
					{#each day?.punches ?? [] as p, i}
						<div class="flex items-center gap-3 rounded-md border p-2.5">
							<span class="w-14 text-lg font-semibold tabular-nums">{p.time}</span>
							<div class="flex flex-1 flex-col text-sm">
								<span class="font-medium">
									{i === 0
										? 'Entrada'
										: i === (day?.punches.length ?? 0) - 1
											? 'Salida'
											: 'Checada'}
								</span>
								<span class="text-xs text-muted-foreground">
									{p.clock} · {p.method}{p.reason ? ` · ${p.reason}` : ''}
								</span>
							</div>
						</div>
					{:else}
						<p class="text-sm text-muted-foreground">No hay checadas este día.</p>
					{/each}
					<p class="text-xs text-muted-foreground">
						Turno Diurno 07:00 – 16:30 · tolerancia 10 min
					</p>
				</section>

				{#if day?.suggestion && canEdit}
					<section class="flex flex-col gap-2">
						<h3 class="text-xs font-medium uppercase tracking-wide text-muted-foreground">
							Lo que propone el sistema
						</h3>
						<div class={`rounded-md p-3 text-base font-semibold ${chipClass(day.suggestion)}`}>
							{suggestionLabel(day.suggestion)}
						</div>
						<div class="flex flex-wrap gap-2">
							{#if target}
								<Button onclick={() => apply(target.incidence, target.hours)}>Aceptar</Button>
							{/if}
							{#if day.suggestion.code !== 'OK'}
								<Button variant="outline" onclick={() => apply(INC.OK, FULL_DAY)}
									>Justificar (✔)</Button
								>
							{/if}
						</div>
						<p class="text-xs text-muted-foreground">
							Para otra incidencia usa el menú del día en la tabla, como siempre.
						</p>
					</section>
				{/if}

				{#if canEdit}
					<section class="flex flex-col gap-2">
						<h3 class="text-xs font-medium uppercase tracking-wide text-muted-foreground">
							Si olvidó checar
						</h3>
						<div class="flex flex-wrap items-end gap-2">
							<label class="flex flex-col gap-1 text-xs text-muted-foreground">
								Hora
								<Input type="time" bind:value={time} class="w-28" />
							</label>
							<label class="flex min-w-48 flex-1 flex-col gap-1 text-xs text-muted-foreground">
								Motivo
								<Input bind:value={reason} placeholder="Ej. no checó salida, autorizó supervisor" />
							</label>
							<Button variant="outline" disabled={saving} onclick={addManual}
								>Agregar checada</Button
							>
						</div>
						<p class="text-xs text-muted-foreground">
							Queda marcada como manual, con quién la puso. Las del reloj nunca se borran.
						</p>
					</section>
				{/if}
			</div>
		</Dialog.Body>
	</Dialog.Content>
</Dialog.Root>
