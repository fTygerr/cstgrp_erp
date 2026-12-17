<script lang="ts">
	import { chipClass, isPending, suggestionLabel, type ClockDay } from './clocks';

	interface Props {
		day: ClockDay | undefined;
		incidence: any;
		hours: any;
		onOpen: () => void;
	}
	let { day, incidence, hours, onOpen }: Props = $props();

	let times = $derived(day?.punches.map((p) => p.time) ?? []);
	let range = $derived(
		times.length === 0
			? ''
			: times.length === 1
				? times[0]
				: `${times[0]} – ${times[times.length - 1]}`
	);
	let pending = $derived(isPending(day?.suggestion ?? null, incidence, hours));
</script>

{#if day && (times.length || day.suggestion)}
	<button
		type="button"
		onclick={onOpen}
		class="flex w-full flex-wrap items-center gap-1 px-1 pt-1 text-left text-[11px] leading-tight hover:bg-muted"
		title="Ver checadas del reloj"
	>
		<span class="tabular-nums text-muted-foreground">{range || 'Sin checadas'}</span>
		{#if pending}
			<span class={`rounded px-1 font-medium ${chipClass(day.suggestion)}`}
				>{suggestionLabel(day.suggestion)}{day.suggestion?.review ? ' · revisar' : ''}</span
			>
		{/if}
	</button>
{/if}
