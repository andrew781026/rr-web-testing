<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Player from 'rrweb-player'
import 'rrweb-player/dist/style.css'

type PlayerOptions = ConstructorParameters<typeof Player>[0]

const props = defineProps<{
  events: unknown[]
  /** Where to open, in ms from the replay's start; by default just before the first user interaction. */
  startAt?: number | null
}>()
const container = ref<HTMLDivElement | null>(null)
let player: Player | null = null

const events = () => props.events as { type: number; timestamp: number; data?: { source?: number } }[]

onMounted(() => {
  if (!container.value) return
  const width = Math.min(container.value.clientWidth || 960, 1024)
  player = new Player({
    target: container.value,
    props: {
      events: props.events as PlayerOptions['props']['events'],
      width,
      height: Math.round(width * 0.56),
      autoPlay: false,
      skipInactive: true,
    },
  })
  goto(props.startAt ?? 0)
})

/**
 * The SDK snapshots the page before the app mounts, so the first frames are often blank: never
 * show anything earlier than just before the first user interaction.
 */
function earliestUseful() {
  const list = events()
  const start = list[0]?.timestamp ?? 0
  const firstInteraction = list.find((e) => e.type === 3 && e.data?.source !== 0) // 0 = DOM mutation
  const last = list[list.length - 1]?.timestamp ?? start
  return (firstInteraction?.timestamp ?? last) - start - 1
}

/** Jump to `ms` from the start of the replay (paused), but not into the blank frames before the app showed up. */
function goto(ms: number) {
  player?.goto(Math.max(0, earliestUseful(), ms), false)
}

defineExpose({ goto })

// Player is a Svelte component; its `$destroy` isn't in the published typings (svelte types aren't installed)
onBeforeUnmount(() => (player as unknown as { $destroy?: () => void } | null)?.$destroy?.())
</script>

<template>
  <div ref="container" class="replay-player" data-testid="replay-player" />
</template>
