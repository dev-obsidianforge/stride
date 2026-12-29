import { View } from 'react-native';
import { Camera, CircleLayer, LineLayer, MapView, ShapeSource, UserLocation } from '@maplibre/maplibre-react-native';
import { P } from './geo';

const STYLE = 'https://tiles.openfreemap.org/styles/dark';
const xy = (p: P) => [p.lon, p.lat];

export default function RunMap({ pts, live, height }: { pts: P[]; live?: boolean; height: number }) {
  const segs: number[][][] = [];
  pts.forEach((p, i) => { if (!i || p.seg !== pts[i - 1].seg) segs.push([]); segs[segs.length - 1].push(xy(p)); });
  const lines = segs.filter(s => s.length > 1);
  const lon = pts.map(p => p.lon), lat = pts.map(p => p.lat);
  const bounds = !live && pts.length > 1 ? {
    ne: [Math.max(...lon), Math.max(...lat)], sw: [Math.min(...lon), Math.min(...lat)],
    paddingTop: 40, paddingBottom: 40, paddingLeft: 40, paddingRight: 40,
  } : undefined;
  const dot = (id: string, p: P, color: string) => (
    <ShapeSource id={id} shape={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: xy(p) } }}>
      <CircleLayer id={id + 'c'} style={{ circleRadius: 7, circleColor: color, circleStrokeWidth: 3, circleStrokeColor: '#090E19' }} />
    </ShapeSource>
  );
  return (
    <View style={{ height, borderRadius: 20, overflow: 'hidden', marginVertical: 12 }}>
      <MapView style={{ flex: 1 }} mapStyle={STYLE} logoEnabled={false} attributionEnabled>
        {live ? <Camera followUserLocation followZoomLevel={16} /> : <Camera defaultSettings={bounds ? { bounds } : { centerCoordinate: pts[0] ? xy(pts[0]) : [0, 0], zoomLevel: pts[0] ? 15 : 1 }} />}
        {lines.length > 0 && <ShapeSource id="route" shape={{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } }}>
          <LineLayer id="line" style={{ lineColor: '#B8A9D9', lineWidth: 5, lineCap: 'round', lineJoin: 'round' }} />
        </ShapeSource>}
        {pts[0] && dot('start', pts[0], '#F2F3FA')}
        {!live && pts.length > 1 && dot('end', pts[pts.length - 1], '#8299CC')}
        {live && <UserLocation visible />}
      </MapView>
    </View>
  );
}
