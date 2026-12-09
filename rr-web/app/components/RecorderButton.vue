<script setup lang="ts">
const { isRecording, events, startRecording, stopRecording, clearEvents, exportToTxt } = useRecorder()

function toggle() {
  if (isRecording.value) stopRecording()
  else startRecording()
}
</script>

<template>
  <div class="recorder">
    <el-button :type="isRecording ? 'danger' : 'primary'" @click="toggle">
      {{ isRecording ? 'Stop Recording' : 'Start Recording' }}
    </el-button>
    <el-button v-if="events.length && !isRecording" type="success" @click="exportToTxt">
      Export ({{ events.length }} events)
    </el-button>
    <el-button v-if="events.length && !isRecording" @click="clearEvents">
      Clear
    </el-button>
  </div>
</template>

<style scoped>
.recorder {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
</style>
