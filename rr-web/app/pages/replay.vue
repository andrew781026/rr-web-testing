<script setup lang="ts">
import { UploadFilled } from '@element-plus/icons-vue'
import type { eventWithTime } from 'rrweb/typings/types'

const playerContainer = ref<HTMLElement | null>(null)
const loaded = ref(false)
const error = ref<string | null>(null)

function onFileChange(file: File) {
  error.value = null
  const reader = new FileReader()
  reader.onload = async (e) => {
    try {
      const lines = (e.target?.result as string).trim().split('\n')
      const events: eventWithTime[] = lines.map((line) => JSON.parse(line))
      const RRWebPlayer = (await import('rrweb-player')).default
      await import('rrweb-player/dist/style.css')
      new RRWebPlayer({
        target: playerContainer.value!,
        props: { events, autoPlay: false },
      })
      loaded.value = true
    } catch {
      error.value = 'Failed to parse file — make sure it is a valid rrweb export.'
    }
  }
  reader.readAsText(file)
  return false
}
</script>

<template>
  <div class="replay-page">
    <div class="replay-page__header">
      <NuxtLink to="/">← Back</NuxtLink>
      <h2>Session Replay</h2>
    </div>

    <el-alert v-if="error" :title="error" type="error" show-icon />

    <el-upload
      v-if="!loaded"
      drag
      accept=".txt"
      :auto-upload="false"
      :on-change="(f: any) => onFileChange(f.raw)"
      :show-file-list="false"
      class="replay-page__upload"
    >
      <el-icon class="el-icon--upload"><upload-filled /></el-icon>
      <div class="el-upload__text">Drop rrweb <em>.txt</em> file here or click to upload</div>
    </el-upload>

    <div ref="playerContainer" v-show="loaded" class="replay-page__player" />
  </div>
</template>

<style scoped>
.replay-page {
  max-width: 900px;
  margin: 2rem auto;
  padding: 0 1rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}
.replay-page__header {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.replay-page__header h2 {
  margin: 0;
}
.replay-page__upload {
  width: 100%;
}
.replay-page__player {
  width: 100%;
}
</style>