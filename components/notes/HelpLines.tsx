/** Found by searching the notes for "help". */
import React from 'react';
import { ScrollView, View } from 'react-native';
import { tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import type { Theme } from './shared';

export const HelpLines = ({ theme }: { theme: Theme }) => (
    <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }}>
      <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 24, borderWidth: 1, borderColor: theme.border }}>
        <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: "900", marginBottom: 16, letterSpacing: -0.3 }}>{tr("You're not alone.")}</Text>
        <View style={{ gap: 16 }}>
          {[
            { label: tr('Crisis Text Line'), detail: tr('Text HOME to 741741'), region: tr('US') },
            { label: tr('National Suicide Prevention'), detail: tr('988 (call or text)'), region: tr('US') },
            { label: "Samaritans", detail: "116 123", region: tr('UK') },
            { label: "Befrienders Worldwide", detail: "befrienders.org", region: tr('Global') },
            { label: "AASRA", detail: "9820466726", region: tr('India') },
          ].map((r, i) => (
            <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: "700" }}>{r.label}</Text>
                <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: "600", marginTop: 2 }}>{r.detail}</Text>
              </View>
              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: "800", opacity: 0.5 }}>{r.region}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
);
