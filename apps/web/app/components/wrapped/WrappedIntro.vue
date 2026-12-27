<script setup lang="ts">
const { year, next } = useWrapped();
</script>

<template>
    <div class="WrappedIntro">
        <div class="si-main">
            <div class="si-cups wr-a1" aria-hidden="true">
                <div v-for="(row, rowIndex) in WRAPPED_CUPS" :key="rowIndex" class="si-cup-row">
                    <span v-for="(color, cupIndex) in row" :key="cupIndex" class="si-cup" :style="{ background: color }"></span>
                </div>
            </div>
            <h1 class="si-title wr-a2">
                <span class="wr-big">BIPO</span>
                <span class="wr-big">WRAPPED</span>
                <span class="wr-big si-year">{{ year }}</span>
            </h1>
            <p class="si-text wr-a3">Ein Jahr Becher, Bomben und nackte Meilen.</p>
        </div>
        <button type="button" class="wr-btn si-start wr-a4" @click="next">Los geht's</button>
    </div>
</template>

<style scoped>
.WrappedIntro{
    display: flex;
    flex: 1;
    flex-direction: column;
}
.si-main{
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 26px;
}
.si-cups{
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.si-cup-row{
    display: flex;
    justify-content: center;
    gap: 8px;
}
.si-cup{
    width: 34px;
    height: 34px;
    border-radius: 17px;
    box-shadow: inset 0 -5px 0 rgba(0, 0, 0, .15);
}
.si-title{
    display: flex;
    flex-direction: column;
    margin: 0;
    font-size: 64px;
}
.si-year{
    color: #51C4EB;
}
.si-text{
    margin: 0;
    font-size: 18px;
    line-height: 1.4;
    opacity: .92;
}
.si-start{
    background: #FFFFFF;
    color: #C93848;
}
</style>
