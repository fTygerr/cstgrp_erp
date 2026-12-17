<script lang="ts">
	import Select from '$lib/components/basic/Select.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import api from '$lib/utils/server';
	import { showError, showSuccess } from '$lib/utils/showToast';
	import { FileDown, PlusCircle } from 'lucide-svelte';
	import CusTable from '$lib/components/basic/CusTable.svelte';
	import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
	import { Badge } from '$lib/components/ui/badge';
	import MenuBar from '$lib/components/basic/MenuBar.svelte';
	import { downloadFile } from '$lib/utils/files';
	import { userData } from '$lib/utils/store';
	import { createQuery } from '@tanstack/svelte-query';
	import {
		getAllOptions,
		getAssistanceAreas,
		getIncidences,
		getOptions,
		getPositions,
		getAreas
	} from '$lib/utils/queries';
	import AssistanceSelect from './AssistanceSelect.svelte';
	import ClockCell from './ClockCell.svelte';
	import ClockDayDialog from './ClockDayDialog.svelte';
	import { isPending, type ClockDay } from './clocks';
	import { refetch } from '$lib/utils/query';

	let assistances: any[] = $state([]);
	let filteredAssistances: any[] = $state([]);
	let dateSelected: any = $state(new Date().toISOString().split('T')[0]);
	let areaSelected: string = $state('');

	// Relojes checadores: checadas de la semana por número de empleado
	let clockWeek: Record<string, ClockDay[]> = $state({});
	let onlyPending = $state(false);
	let dialogOpen = $state(false);
	// se guarda el id de la fila (no su posición): la lista se recarga cada 5 s
	let dialogId: number | null = $state(null);
	let dialogDay: number = $state(0);
	let dialogAssistance = $derived(
		dialogId === null ? null : assistances.find((a) => Number(a.id) === dialogId) || null
	);

	function rowPending(a: any) {
		const days = clockWeek[String(a.noEmpleado)];
		if (!days) return false;
		return [0, 1, 2, 3, 4].some((d) =>
			isPending(days[d]?.suggestion ?? null, a['incidenceId' + d], a['hours' + d])
		);
	}

	function filterAssistances() {
		filteredAssistances = assistances.filter((e) => {
			return Number(e.actualAreaId) === Number(areaSelected) && (!onlyPending || rowPending(e));
		});
	}

	const clockWeekQuery = createQuery({
		queryKey: ['clock-week'],
		queryFn: async () => {
			try {
				clockWeek = (await api.get('/clocks/week/' + dateSelected)).data.employees;
			} catch {
				clockWeek = {};
			}
			return null;
		},
		refetchInterval: 30000
	});
	$clockWeekQuery.data;

	const devicesQuery = createQuery({
		queryKey: ['clock-devices'],
		queryFn: async () => (await api.get('/clocks/devices')).data,
		refetchInterval: 15000
	});

	let pendingCount = $derived(
		assistances.filter((e) => Number(e.actualAreaId) === Number(areaSelected) && rowPending(e))
			.length
	);

	function openDay(i: number, d: number) {
		dialogId = Number(filteredAssistances[i].id);
		dialogDay = d;
		dialogOpen = true;
	}

	async function applyFromClock(incidence: string, hours: number) {
		const d = dialogDay;
		const row = assistances.find((a) => Number(a.id) === dialogId);
		if (!row) return showError(null, 'No se encontró la fila, recarga la página');
		row['incidenceId' + d] = incidence;
		row['hours' + d] = hours;
		try {
			await saveAssistanceRow(row);
			showSuccess('Asistencia actualizada');
		} catch (err: any) {
			showError(err);
		}
		refetch(['assistance-week']);
	}

	const positionQuery = createQuery({
		queryKey: ['assistance-week'],
		queryFn: async () => {
			assistances = (await api.get('/assistance/week/' + dateSelected)).data;
			filterAssistances();
			return null;
		},
		refetchInterval: 5000
	});
	$positionQuery.data;

	const positionsQuery = createQuery({ queryKey: ['positions'], queryFn: getPositions });
	const incidencesQuery = createQuery({ queryKey: ['incidences'], queryFn: getIncidences });

	const assistanceAreasQuery = createQuery({
		queryKey: ['assistance-areas'],
		queryFn: getAssistanceAreas
	});
	const areasQuery = createQuery({
		queryKey: ['areas'],
		queryFn: getAreas
	});

	let incidences = $derived(getAllOptions($incidencesQuery.data));
	let assistanceAreas = $derived(getOptions($assistanceAreasQuery.data));
	let areas = $derived(getOptions($areasQuery.data));
	let allAreas = $derived(getAllOptions($areasQuery.data));

	async function editAssistance(i: number) {
		await saveAssistanceRow(filteredAssistances[i]);
	}

	async function saveAssistanceRow(row: any) {
		await api.put('assistance', {
			...row,
			id: parseInt(row.id || ''),
			incidenceId0: parseInt(row.incidenceId0 || ''),
			incidenceId1: parseInt(row.incidenceId1 || ''),
			incidenceId2: parseInt(row.incidenceId2 || ''),
			incidenceId3: parseInt(row.incidenceId3 || ''),
			incidenceId4: parseInt(row.incidenceId4 || ''),
			areaId0: parseInt(row.areaId0 || ''),
			areaId1: parseInt(row.areaId1 || ''),
			areaId2: parseInt(row.areaId2 || ''),
			areaId3: parseInt(row.areaId3 || ''),
			areaId4: parseInt(row.areaId4 || ''),
			hours0: parseInt(row.hours0),
			hours1: parseInt(row.hours1),
			hours2: parseInt(row.hours2),
			hours3: parseInt(row.hours3),
			hours4: parseInt(row.hours4),
			supportmin0: parseInt(row.supportmin0),
			supportmin1: parseInt(row.supportmin1),
			supportmin2: parseInt(row.supportmin2),
			supportmin3: parseInt(row.supportmin3),
			supportmin4: parseInt(row.supportmin4)
		});
	}

	async function createWeek() {
		await api.post('/assistance', {
			date: dateSelected
		});
		showSuccess('Semana generada');
		refetch(['assistance-week']);
	}

	async function exportList() {
		downloadFile({
			url: '/assistance/export',
			name: 'Lista de asistencia.pdf',
			params: {
				date: dateSelected
			}
		});
	}
</script>

<MenuBar>
	{#snippet left()}
		<Select
			menu
			class="w-72"
			placeholder="Eligir Area"
			items={assistanceAreas}
			bind:value={areaSelected}
			onValueChange={() => filterAssistances()}
		/>
		<Input
			menu
			type="date"
			bind:value={dateSelected}
			onchange={() => {
				refetch(['assistance-week']);
				refetch(['clock-week']);
			}}
			class="max-w-36"
		/>
		<label class="flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs">
			<input type="checkbox" bind:checked={onlyPending} onchange={() => filterAssistances()} />
			Solo por revisar{#if areaSelected && pendingCount}<span
					class="rounded bg-orange-100 px-1 font-medium text-orange-900">{pendingCount}</span
				>{/if}
		</label>
		{#each $devicesQuery.data?.filter((d: any) => d.enabled) ?? [] as dev}
			<span
				class="flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs"
				title={dev.lastSeen
					? 'Última señal: ' + new Date(dev.lastSeen).toLocaleString('es-MX')
					: 'Sin señal'}
			>
				<span class={`size-2 rounded-full ${dev.online ? 'bg-green-600' : 'bg-neutral-400'}`}
				></span>
				{dev.alias || dev.sn}
				<span class="text-muted-foreground">{dev.online ? 'en línea' : 'sin conexión'}</span>
			</span>
		{/each}
	{/snippet}
	{#snippet right()}
		{#if $userData?.permissions.assistance === 3}
			<Button onclick={exportList} size="icon" variant="outline"
				><FileDown class="size-3.5" /></Button
			>
			<Button onclick={createWeek} size="action"
				><PlusCircle class="size-3.5" />Generar semana</Button
			>
		{/if}
	{/snippet}
</MenuBar>

<CusTable>
	<TableHeader>
		<TableHead class="w-[1%]">No</TableHead>
		<TableHead class="w-[20%]">Nombre</TableHead>
		<TableHead class="w-[1%]">Posicion</TableHead>
		<TableHead class="w-[10%]">Lunes</TableHead>
		<TableHead class="w-[10%]">Martes</TableHead>
		<TableHead class="w-[10%]">Miercoles</TableHead>
		<TableHead class="w-[10%]">Jueves</TableHead>
		<TableHead class="w-[10%]">Viernes</TableHead>
	</TableHeader>
	<TableBody>
		{#each filteredAssistances as assistance, i}
			<TableRow>
				<TableCell>{assistance.noEmpleado}</TableCell>
				<TableCell
					>{assistance.name}

					{#if assistance.actualAreaId !== assistance.areaId && assistance.actualAreaId !== null}
						<Badge color="red" class="ml-0.5 text-xs"
							>{allAreas.find((e) => e.value === assistance.areaId)?.name}</Badge
						>
					{/if}
				</TableCell>

				<TableCell
					><Badge color={$positionsQuery.data?.[assistance.positionId]?.color}
						>{$positionsQuery.data?.[assistance.positionId]?.name || ''}</Badge
					></TableCell
				>
				{#each [0, 1, 2, 3, 4] as d}
					<TableCell class="p-[1px] py-[2px] align-top">
						<ClockCell
							day={clockWeek[String(assistance.noEmpleado)]?.[d]}
							incidence={assistance['incidenceId' + d]}
							hours={assistance['hours' + d]}
							onOpen={() => openDay(i, d)}
						/>
						<AssistanceSelect
							{areas}
							{incidences}
							bind:areaId={filteredAssistances[i]['areaId' + d]}
							bind:value={filteredAssistances[i]['incidenceId' + d]}
							bind:hours={filteredAssistances[i]['hours' + d]}
							bind:supportmin={filteredAssistances[i]['supportmin' + d]}
							onValueChange={() => editAssistance(i)}
						/>
					</TableCell>
				{/each}
			</TableRow>
		{/each}
		{#if !filteredAssistances[0]}
			<TableRow>
				<TableCell class="col-span-9 h-10"></TableCell>
				<TableCell class="col-span-9 h-10"></TableCell>
				<TableCell class="col-span-9 h-10"></TableCell>
				<TableCell class="col-span-9 h-10"></TableCell>
				<TableCell class="col-span-9 h-10"></TableCell>
				<TableCell class="col-span-9 h-10"></TableCell>
			</TableRow>
		{/if}
	</TableBody>
</CusTable>

{#if dialogAssistance}
	<ClockDayDialog
		bind:open={dialogOpen}
		noEmpleado={String(dialogAssistance.noEmpleado)}
		name={dialogAssistance.name}
		day={clockWeek[String(dialogAssistance.noEmpleado)]?.[dialogDay]}
		canEdit={($userData?.permissions.assistance ?? 0) >= 2}
		onApply={applyFromClock}
	/>
{/if}
