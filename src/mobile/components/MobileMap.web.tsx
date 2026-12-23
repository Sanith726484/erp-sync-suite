import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { GpsLog, Visit, NearbyDealersResult } from '../../api';
import { MAP_HTML, routePayload, proximityPayload } from './mapHtml';

// Web build only (Metro picks *.web.tsx): react-native-webview has no web version, so the
// same Leaflet page runs in an iframe and is driven by calling its window functions directly.
interface MobileMapProps {
  logs: GpsLog[];
  visits: Visit[];
  position?: { latitude: number; longitude: number } | null;
  proximity?: NearbyDealersResult | null;
}

export const MobileMap: React.FC<MobileMapProps> = ({ logs, visits, position = null, proximity = null }) => {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const route = routePayload(logs, visits);
  const prox = proximityPayload(position, proximity);
  const latest = useRef({ route, prox });
  latest.current = { route, prox };

  const call = (fn: 'drawRoute' | 'updateProximity', data: unknown) => {
    const win = frameRef.current?.contentWindow as any;
    if (win && typeof win[fn] === 'function') win[fn](data);
  };

  useEffect(() => call('drawRoute', route), [logs, visits]);
  useEffect(() => call('updateProximity', prox), [position, proximity]);

  return (
    <View style={styles.container}>
      {React.createElement('iframe', {
        ref: frameRef,
        srcDoc: MAP_HTML,
        title: 'Route map',
        style: { border: 0, width: '100%', height: '100%' },
        onLoad: () => {
          call('drawRoute', latest.current.route);
          call('updateProximity', latest.current.prox);
        },
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#1e293b',
    backgroundColor: '#05080e',
  },
});
