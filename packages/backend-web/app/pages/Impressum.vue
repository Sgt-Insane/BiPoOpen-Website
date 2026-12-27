<script setup lang="ts">
usePageMeta('Impressum', 'Anbieter und Kontakt', { icon: 'legal' });
</script>

<template>
    <LegalPage title="Impressum">
        <h2>Angaben gemäß § 5 DDG</h2>
        <p>
            Simon Weck<br>
            Varenseller Str. 8<br>
            33378 Rheda-Wiedenbrück
        </p>

        <h2>Kontakt</h2>
        <p>
            Telefon: <a href="tel:+4917671236857">0176 71236857</a><br>
            E-Mail: <a href="mailto:Simon.Weck98@yahoo.de">Simon.Weck98@yahoo.de</a>
        </p>

        <h2>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2>
        <p>Simon Weck, Anschrift wie oben</p>

        <p>Wie wir mit persönlichen Daten umgehen, steht in der <NuxtLink to="/Datenschutz">Datenschutzerklärung</NuxtLink>.</p>
    </LegalPage>
</template>
