<template>
  <!-- Loading state sized to match a PostCard with a carousel to prevent layout jump. -->
  <article class="feed-post-card skeleton-card" aria-hidden="true">
    <div class="card-body">
      <div class="sk" style="width: 210px; height: 18px"></div>
      <div class="sk" style="width: 78%; height: 22px"></div>
      <div class="sk" style="width: 96%; height: 16px"></div>
      <div class="sk" style="width: 82%; height: 16px"></div>
      <div class="sk skeleton-carousel"></div>
      <div class="row" style="margin-top: 6px; gap: 8px">
        <div class="sk" style="width: 64px; height: 32px; border-radius: 999px"></div>
        <div class="sk" style="width: 78px; height: 32px; border-radius: 999px"></div>
      </div>
    </div>
  </article>
</template>
