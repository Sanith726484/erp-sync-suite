import React, { useRef, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { GpsLog, Visit, NearbyDealersResult } from '../../api';
import { MAP_HTML, routePayload, proximityPayload } from './mapHtml';

interface MobileMapProps {
  logs: GpsLog[];
  visits: Visit[];
  // Live layer: the salesperson's position, their Zone circles, the radius around them and the dealers in it.
  position?: { latitude: number; longitude: number } | null;
  proximity?: NearbyDealersResult | null;
}

export const MobileMap: React.FC<MobileMapProps> = ({ logs, visits, position = null, proximity = null }) => {
  const webViewRef = useRef<WebView>(null);
  const routeScriptRef = useRef('');
  const proximityScriptRef = useRef('');


  // Inject update event when parameters change. The latest scripts are also replayed on
  // load, in case the data arrived before the WebView finished loading Leaflet.
  useEffect(() => {
    const dataPayload = JSON.stringify(routePayload(logs, visits));
    routeScriptRef.current = `if (window.drawRoute) { window.drawRoute(${dataPayload}); } true;`;
    webViewRef.current?.injectJavaScript(routeScriptRef.current);
  }, [logs, visits]);

  useEffect(() => {
    const dataPayload = JSON.stringify(proximityPayload(position, proximity));
    proximityScriptRef.current = `if (window.updateProximity) { window.updateProximity(${dataPayload}); } true;`;
    webViewRef.current?.injectJavaScript(proximityScriptRef.current);
  }, [position, proximity]);

  const replayScripts = () => {
    if (routeScriptRef.current) webViewRef.current?.injectJavaScript(routeScriptRef.current);
    if (proximityScriptRef.current) webViewRef.current?.injectJavaScript(proximityScriptRef.current);
  };

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: MAP_HTML }}
        style={{ flex: 1 }}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        onLoadEnd={replayScripts}
      />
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
