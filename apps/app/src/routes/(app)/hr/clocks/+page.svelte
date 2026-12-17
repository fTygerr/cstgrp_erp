<script lang="ts">
	import MenuBar from '$lib/components/basic/MenuBar.svelte';
	import CusTable from '$lib/components/basic/CusTable.svelte';
	import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import api from '$lib/utils/server';
	import { createQuery } from '@tanstack/svelte-query';
	import { refetch } from '$lib/utils/query';
	import { showError, showSuccess } from '$lib/utils/showToast';
	import { userData } from '$lib/utils/store';

	const devicesQuery = createQuery({
		queryKey: ['clock-devices'],
		queryFn: async () => (await api.get('/clocks/devices')).data,
		refetchInterval: 15000
	});
	const enrollmentQuery = createQuery({
		queryKey: ['clock-enrollment'],
		queryFn: async () => (await api.get('/clocks/enrollment')).data,
		refetchInterval: 30000
	});

	let search = $state('');
	let onlyMissing = $state(false);
	let rows = $derived(
		($enrollmentQuery.data ?? []).filter((r: any) => {
			const q = search.trim().toLowerCase();
			if (onlyMissing && r.fingerprints + r.faces > 0) return false;
			return !q || String(r.noEmpleado).includes(q) || r.name.toLowerCase().includes(q);
		})
	);
	let total = $derived(($enrollmentQuery.data ?? []).length);
	let enrolled = $derived(
		($enrollmentQuery.data ?? []).filter((r: any) => r.fingerprints + r.faces > 0).length
	);
	let enabledClocks = $derived(($devicesQuery.data ?? []).filter((d: any) => d.enabled));

	function ago(s: number | null) {
		if (s === null || s === undefined) return 'nunca';
		if (s < 60) return `hace ${s} s`;
		if (s < 3600) return `hace ${Math.round(s / 60)} min`;
		if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
		return `hace ${Math.round(s / 86400)} días`;
	}

	async function enable(sn: string) {
		const alias = prompt('Nombre para este reloj (ej. Reloj 2):', 'Reloj 2');
		if (!alias) return;
		try {
			await api.post('/clocks/devices/enable', { sn, alias });
			showSuccess('Reloj autorizado. Recibirá a todos los usuarios en unos minutos.');
			refetch(['clock-devices']);
		} catch (err: any) {
			showError(err);
		}
	}
</script>

<MenuBar>
	{#snippet left()}
		<Input menu placeholder="Buscar por número o nombre" bind:value={search} class="w-64" />
		<label class="flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs">
			<input type="checkbox" bind:checked={onlyMissing} /> Solo sin huella
		</label>
	{/snippet}
</MenuBar>

<div class="flex flex-wrap gap-3 border-b p-3">
	{#each $devicesQuery.data ?? [] as dev}
		<div class="flex min-w-64 flex-1 flex-col gap-1.5 rounded-lg border p-3">
			<div class="flex items-center justify-between gap-2">
				<span class="font-semibold">{dev.alias || 'Reloj sin autorizar'}</span>
				{#if !dev.enabled}
					<span class="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Pendiente</span
					>
				{:else if dev.online}
					<span
						class="flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800"
						><span class="size-1.5 rounded-full bg-green-600"></span>En línea</span
					>
				{:else}
					<span class="rounded-full bg-muted px-2 py-0.5 text-xs">Sin conexión</span>
				{/if}
			</div>
			<span class="text-xs text-muted-foreground"
				>Serial {dev.sn} · última señal {ago(dev.secondsAgo)}</span
			>
			{#if dev.enabled}
				<div class="flex gap-4 text-xs text-muted-foreground">
					<span><b class="text-base text-foreground">{dev.users ?? '—'}</b> usuarios</span>
					<span><b class="text-base text-foreground">{dev.fingerprints ?? '—'}</b> huellas</span>
					<span><b class="text-base text-foreground">{dev.faces ?? '—'}</b> rostros</span>
				</div>
			{:else if ($userData?.permissions.assistance ?? 0) >= 3}
				<Button size="action" class="w-max" onclick={() => enable(dev.sn)}>Autorizar reloj</Button>
			{/if}
		</div>
	{/each}
	<div
		class="flex min-w-64 flex-1 flex-col gap-1.5 rounded-lg border border-orange-200 bg-orange-50 p-3"
	>
		<span class="font-semibold text-orange-900">Registro de huellas</span>
		<div class="h-2 overflow-hidden rounded-full bg-orange-200">
			<div
				class="h-full bg-orange-600"
				style={`width: ${total ? (enrolled / total) * 100 : 0}%`}
			></div>
		</div>
		<span class="text-xs text-orange-900"
			>{enrolled} de {total} empleados activos con huella o rostro{enabledClocks.length
				? ''
				: ' · ningún reloj conectado'}</span
		>
	</div>
</div>

<CusTable>
	<TableHeader>
		<TableHead class="w-[1%]">No</TableHead>
		<TableHead>Nombre</TableHead>
		<TableHead>Nombre en el reloj</TableHead>
		<TableHead>Área</TableHead>
		<TableHead>Huella</TableHead>
		<TableHead>Rostro</TableHead>
	</TableHeader>
	<TableBody>
		{#each rows as r}
			<TableRow>
				<TableCell>{r.noEmpleado}</TableCell>
				<TableCell>{r.name}</TableCell>
				<TableCell>
					{#if r.inClocks}{r.clockName}{:else}<span class="text-xs text-amber-700"
							>No está en los relojes</span
						>{/if}
				</TableCell>
				<TableCell>{r.area || ''}</TableCell>
				<TableCell>
					{#if r.fingerprints}
						<span class="rounded bg-green-100 px-1.5 text-xs text-green-800"
							>{r.fingerprints} {r.fingerprints === 1 ? 'dedo' : 'dedos'}</span
						>
					{:else}
						<span class="rounded bg-red-100 px-1.5 text-xs text-red-800">Falta</span>
					{/if}
				</TableCell>
				<TableCell>
					{#if r.faces}<span class="rounded bg-green-100 px-1.5 text-xs text-green-800">Sí</span
						>{:else}<span class="text-muted-foreground">—</span>{/if}
				</TableCell>
			</TableRow>
		{/each}
	</TableBody>
</CusTable>
