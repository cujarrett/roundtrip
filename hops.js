// One real request, hop by hop. Values come from the live cluster.
// A command that names this site shows no output, because the output depends on where it runs.
export const CAPTURED = '31 Dec 2026, 15:40 UTC';
// This site is the app on the trip. Its name comes from wherever it is served.
export const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
export const SITE = LOCAL ? 'roundtrip.mattjarrett.dev' : location.hostname;
export const URL = '/api/stats/cluster?range=1d';

const GIT = 'https://github.com/cujarrett/homelab/blob/main/';

// Color by type, the same set demo-spa uses. `you` is the visitor.
export const TYPES = {
  you: { label: 'You', bg: '#ffd500', ink: '#0c0d0f' },
  cloud: { label: 'Cloudflare', bg: '#10122b', ink: '#ffffff', line: '#8fff00' },
  platform: { label: 'Cluster', bg: '#f7f3e3', ink: '#0c0d0f' },
  security: { label: 'Security', bg: '#4b22ff', ink: '#ffffff' },
  app: { label: 'App', bg: '#8fff00', ink: '#0c0d0f' },
};

const LETTER = ['GET /api/stats/cluster', `host: ${SITE}`, 'user-agent: Mozilla/5.0'];
const FROM_CF = ['cf-connecting-ip: <your address>', 'cf-ipcity: <your city>', 'cf-ipcountry: <your country>'];
const FROM_TRAEFIK = ['x-forwarded-for: 10.244.2.90', 'x-forwarded-proto: https'];
const TO_API = ['GET /stats/cluster', 'host: homelab-stats.homelab-stats.svc.cluster.local', `x-forwarded-host: ${SITE}`, 'user-agent: Mozilla/5.0'];

// Whether the wire into each hop is locked, in hop order.
export const LOCKED_LEG = [false, true, false, true, false, true, true, false, false, true, true];

// pkt: what the request looks like as it leaves this hop.
// hot: the letter lines this hop wrote. shut: nobody on the wire can read the letter.
export const HOPS = [
  {
    id: 'you', type: 'you', short: 'You', name: 'Your browser', where: 'Your device',
    say: 'You ask for one small file. DNS hands your browser a Cloudflare address, so the homelab keeps its own address to itself.',
    facts: [['DNS answer', 'two addresses, both Cloudflare'], ['Connection', 'TCP port 443, TLS 1.3, HTTP/2']],
    proof: `$ dig +short ${SITE}`,
    pkt: { from: 'your device', to: 'Cloudflare, port 443', proto: 'TCP', shut: true, lock: 'TLS 1.3. You and Cloudflare hold the keys.', letter: LETTER, hot: LETTER },
  },
  {
    id: 'edge', type: 'cloud', short: 'Edge', name: 'Cloudflare edge', where: 'The Cloudflare site nearest you',
    say: 'Cloudflare opens the lock. It checks you are a person, then writes your address and city on the request.',
    facts: [['TLS ends', 'Cloudflare holds the certificate your browser sees'], ['Checks', 'Bot Fight Mode and the firewall rules'], ['Writes', 'Cf-Connecting-Ip, Cf-Ipcity, Cf-Ipcountry, X-Visitor-Type'], ['Kept in', 'the Cloudflare dashboard']],
    proof: `$ curl -sv -A "Mozilla/5.0" "https://${SITE}${URL}"`,
    pkt: { from: 'Cloudflare ORD', to: 'the tunnel', proto: 'inside Cloudflare', shut: false, lock: 'Open. Cloudflare reads it and adds lines.', letter: [...LETTER, ...FROM_CF], hot: FROM_CF },
  },
  {
    id: 'tunnel', type: 'cloud', short: 'Tunnel', name: 'Tunnel', where: 'Cloudflare ORD to the homelab',
    say: 'The homelab phoned Cloudflare first and left the line open. Your request rides that line home, so the router needs no open door.',
    facts: [['Who dialed', 'cloudflared, outbound from the homelab'], ['Transport', 'QUIC to Cloudflare site ord08'], ['Key exchange', 'X25519MLKEM768, safe against quantum computers'], ['Rules', 'version 12, 14 rules, held by Cloudflare']],
    // 198.41.200.233 is Cloudflare's own server, the far end of the tunnel. It is public, and the homelab's address is never shown.
    proof: '$ kubectl -n cloudflare logs deploy/cloudflared\nINF Registered tunnel connection connIndex=3\n    ip=198.41.200.233 key_exchange=X25519MLKEM768\n    location=ord08 protocol=quic',
    src: GIT + 'docs/post-quantum.md',
    pkt: { from: 'Cloudflare ord08', to: 'cloudflared 10.244.2.90', proto: 'QUIC over UDP', shut: true, lock: 'QUIC with TLS 1.3 and a post-quantum key.', letter: [...LETTER, ...FROM_CF], hot: [] },
  },
  {
    id: 'cloudflared', type: 'platform', short: 'cloudflared', name: 'cloudflared', where: 'Pod on worker-2 or worker-3, 2 replicas',
    say: 'This pod is the home end of the line. It finds the hostname in its rule list. Every rule says the same thing: go to Traefik.',
    facts: [['Rule', `${SITE} goes to https://traefik.kube-system.svc.cluster.local:443`], ['Server name sent', SITE], ['Certificate check', 'on'], ['Pods', '10.244.2.90 on worker-2, 10.244.3.206 on worker-3']],
    proof: '$ kubectl -n cloudflare get pod -o wide\ncloudflared-6979f6db4c-fhrrm  10.244.3.206  workloads-prod-a-worker-3\ncloudflared-6979f6db4c-j6tnj  10.244.2.90   workloads-prod-a-worker-2',
    src: GIT + 'cluster/cloudflare/cloudflared.yaml',
    pkt: { from: 'cloudflared 10.244.2.90', to: 'traefik.kube-system.svc.cluster.local:443', proto: 'TCP', shut: true, lock: 'A new TLS 1.3 lock, cloudflared to Traefik.', letter: [...LETTER, ...FROM_CF], hot: [] },
  },
  {
    id: 'dns', type: 'platform', short: 'CoreDNS', name: 'CoreDNS', where: 'Service kube-dns 10.96.0.10, pods on worker-1 and worker-2',
    say: 'cloudflared has a name and needs a number. CoreDNS answers: Traefik is at 10.103.88.130.',
    facts: [['Question', 'traefik.kube-system.svc.cluster.local'], ['First tries', 'the name has 4 dots and ndots is 5, so the pod tries three longer names first and gets "no such name"'], ['Answer', '10.103.88.130']],
    proof: '$ kubectl -n kube-system get svc kube-dns traefik\nkube-dns  ClusterIP     10.96.0.10\ntraefik   LoadBalancer  10.103.88.130',
    pkt: { from: 'cloudflared 10.244.2.90', to: '10.96.0.10:53', proto: 'UDP', shut: false, lock: 'Open. DNS inside the cluster is plain.', letter: ['A? traefik.kube-system.svc.cluster.local', 'A  10.103.88.130'], hot: ['A  10.103.88.130'] },
  },
  {
    id: 'cilium', type: 'platform', short: 'Cilium', name: 'Cilium', where: 'eBPF in the Linux kernel of the node',
    say: '10.103.88.130 is a made-up address. No machine owns it. Cilium swaps it for a real Traefik pod as the packet leaves cloudflared.',
    facts: [['kube-proxy', 'not installed, Cilium does its job'], ['Swap', '10.103.88.130:443 becomes a Traefik pod on port 8443'], ['Picks from', '10.244.0.104, 10.244.1.104, 10.244.2.68, 10.244.3.144'], ['Between nodes', 'the packet is wrapped in VXLAN']],
    proof: '$ kubectl -n kube-system get ds kube-proxy\nError from server (NotFound)\n$ kubectl -n kube-system get cm cilium-config -o yaml\nkube-proxy-replacement: "true"\nrouting-mode: tunnel\ntunnel-protocol: vxlan',
    src: GIT + 'cluster/argocd/cilium.yaml',
    pkt: { from: 'cloudflared 10.244.2.90', to: 'Traefik 10.244.1.104:8443', proto: 'TCP in VXLAN', shut: true, lock: 'Still locked for Traefik.', letter: [...LETTER, ...FROM_CF], hot: [], rewrote: 'was 10.103.88.130:443' },
  },
  {
    id: 'traefik', type: 'platform', short: 'Traefik', name: 'Traefik', where: 'One pod on each of the 4 nodes',
    say: 'Traefik opens the second lock with the real certificate. Now it can read which site you want.',
    facts: [['Gateway', 'traefik-gateway, listener websecure, port 8443'], ['Certificate', 'public-tls from Let\'s Encrypt'], ['Oldest TLS allowed', '1.3'], ['Writes', 'X-Forwarded-For with the cloudflared pod address'], ['Control plane', 'told Traefik about every route ahead of time, so no request passes through it']],
    proof: '$ kubectl -n kube-system get gateway traefik-gateway\nwebsecure  8443  HTTPS  public-tls local-lab-tls\nsandbox    8444  HTTPS  public-tls',
    src: GIT + 'cluster/argocd/traefik.yaml',
    pkt: { from: 'cloudflared 10.244.2.90', to: 'Traefik 10.244.1.104:8443', proto: 'TCP in VXLAN', shut: false, lock: 'Open. Traefik reads the host and path.', letter: [...LETTER, ...FROM_CF, ...FROM_TRAEFIK], hot: FROM_TRAEFIK },
  },
  {
    id: 'route', type: 'platform', short: 'HTTPRoute', name: 'HTTPRoute', where: 'Namespace roundtrip',
    say: 'Traefik looks up the route for this site. It counts your request against a limit, then picks the pod.',
    facts: [['HTTPRoute roundtrip', `host ${SITE}, any path`], ['Middleware roundtrip-ratelimit', '300 a minute, burst 100, counted per Cf-Connecting-Ip'], ['Service roundtrip', 'port 80 to pod port 8080'], ['Traefik dials', 'the pod address itself, in plain HTTP']],
    proof: '$ kubectl -n roundtrip get httproute,endpointslice',
    src: GIT + 'platform/spa/composition.yaml',
    pkt: { from: 'Traefik 10.244.1.104', to: 'the roundtrip pod, port 8080', proto: 'TCP in VXLAN', shut: false, lock: 'Open. Plain HTTP from Traefik to the pod.', letter: [...LETTER, ...FROM_CF, ...FROM_TRAEFIK], hot: [] },
  },
  {
    id: 'spa', type: 'app', short: 'roundtrip', name: 'roundtrip pod', where: 'This site',
    say: 'Two programs share this pod. Envoy checks the request may come in. nginx sees /api/stats/ and passes it to homelab-stats.',
    facts: [['istio-proxy (Envoy)', 'port 8080 takes plain HTTP, because Traefik runs outside the mesh'], ['AuthorizationPolicy roundtrip', 'allows port 8080'], ['nginx', 'turns away scanners by user agent, so plain curl gets 403'], ['location /api/stats/', 'proxy_pass to homelab-stats, with the Host line rewritten']],
    proof: '$ kubectl -n roundtrip get cm roundtrip-nginx-config -o yaml',
    src: GIT + 'platform/spa/composition.yaml',
    pkt: { from: 'nginx in roundtrip', to: 'homelab-stats.homelab-stats.svc.cluster.local:80', proto: 'TCP', shut: false, lock: 'Open, and still inside the pod.', letter: TO_API, hot: TO_API.slice(1, 3) },
  },
  {
    id: 'mesh', type: 'security', short: 'mTLS', name: 'Istio mTLS', where: 'Envoy in roundtrip to Envoy in homelab-stats',
    say: 'Envoy locks the request again and shows an ID card. homelab-stats opens only for the sites on its list.',
    facts: [['ID card', 'cluster.local/ns/roundtrip/sa/roundtrip'], ['AuthorizationPolicy homelab-stats', 'lets in the ID cards it names'], ['Lock', 'TLS 1.3 with X25519MLKEM768'], ['Lands on', '10.244.3.15:8080, on worker-3']],
    proof: '$ kubectl -n homelab-stats get authorizationpolicy homelab-stats -o yaml',
    src: GIT + 'platform/api/composition.yaml',
    pkt: { from: 'roundtrip', to: 'homelab-stats 10.244.3.15:8080', proto: 'TCP', shut: true, lock: 'Istio mutual TLS. Both ends prove who they are.', letter: TO_API, hot: [] },
  },
  {
    id: 'api', type: 'app', short: 'homelab-stats', name: 'homelab-stats', where: 'worker-3, 10.244.3.15, a Go program',
    say: 'A Go program matches the path to one function. It answers with numbers about the cluster you just crossed.',
    facts: [['Route', 'GET /stats/cluster runs clusterHandler'], ['The numbers', 'a fixed list of Prometheus queries'], ['Kept fresh', 'read again once a minute, and shared by every visitor'], ['Left out', 'visitors, addresses and guest names']],
    proof: '$ kubectl -n homelab-stats get pod -o wide\nhomelab-stats-5d5f469f76-jqxrc  10.244.3.15  workloads-prod-a-worker-3',
    src: 'https://github.com/cujarrett/homelab-stats/blob/main/main.go',
    pkt: { from: 'Envoy in homelab-stats', to: 'the Go program on port 8080', proto: 'TCP', shut: false, lock: 'Open. Envoy unlocked it for the app.', letter: TO_API, hot: [] },
  },
  {
    id: 'answer', type: 'you', short: 'Answer', name: 'The answer', where: 'Back the way it came', at: 0,
    say: 'The answer goes back along the same path. It picks up stamps on the way, and your browser can read them.',
    facts: [['server: cloudflare', 'the edge sent it'], ['cf-ray', 'ends with the airport code of the Cloudflare site you reached'], ['x-envoy-decorator-operation', 'written by Envoy in the roundtrip pod'], ['cache-control: public, max-age=60', 'the numbers are good for a minute']],
    proof: `$ curl -sv -A "Mozilla/5.0" "https://${SITE}${URL}"`,
    live: true,
    pkt: { from: 'Cloudflare', to: 'your device', proto: 'TCP', shut: true, lock: 'TLS 1.3 again, Cloudflare to you.', letter: ['HTTP/2 200', 'content-type: application/json', 'cache-control: public, max-age=60', 'server: cloudflare'], hot: ['server: cloudflare'] },
  },
];
