<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Player from 'rrweb-player'
import 'rrweb-player/dist/style.css'

type PlayerOptions = ConstructorParameters<typeof Player>[0]

const props = defineProps<{ events: unknown[] }>()
const container = ref<HTMLDivElement | null>(null)
let player: Player | null = null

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
  // The SDK snapshots the page before the app mounts, so frame 0 is often blank.
  // Show the page as it was just before the first user interaction instead.
  const events = props.events as { type: number; timestamp: number; data?: { source?: number } }[]
  const start = events[0]?.timestamp ?? 0
  const firstInteraction = events.find((e) => e.type === 3 && e.data?.source !== 0) // 0 = DOM mutation
  const last = events[events.length - 1]?.timestamp ?? start
  player.goto(Math.max(0, (firstInteraction?.timestamp ?? last) - start - 1), false)
})

// Player is a Svelte component; its `$destroy` isn't in the published typings (svelte types aren't installed)
onBeforeUnmount(() => (player as unknown as { $destroy?: () => void } | null)?.$destroy?.())
</script>

<template>
  <div ref="container" class="replay-player" data-testid="replay-player" />
</template>
