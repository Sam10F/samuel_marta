<script setup lang="ts">
import { footerParagraphs } from '../../shared/presentation'
import type { WeddingDocument } from '../../shared/types'

const props = defineProps<{
  doc: WeddingDocument | null
}>()

const paragraphs = computed(() => footerParagraphs(props.doc))

function external(href: string) {
  return /^https?:/i.test(href)
}
</script>

<template>
  <footer v-if="paragraphs.length" class="site-footer">
    <div class="site-footer-inner">
      <LineOrnament />
      <p v-for="(paragraph, index) in paragraphs" :key="index">
        <template v-for="(run, runIndex) in paragraph" :key="runIndex">
          <a
            v-if="run.href"
            :href="run.href"
            :target="external(run.href) ? '_blank' : undefined"
            :rel="external(run.href) ? 'noopener noreferrer' : undefined"
            >{{ run.text }}</a
          >
          <template v-else>{{ run.text }}</template>
        </template>
      </p>
    </div>
  </footer>
</template>
