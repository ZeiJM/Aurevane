// Eight samples per axis from each painted regional-ground-v05 material.
// This synchronous first-paint mip uses the same colours and phase as the full sheet.
const pixels =
  'prkloLUgp7YiorYdrLojpbYemrIaoLYfjbUnoL04jrcsk7sshLQkhbEwhbMmircn0dXvzNHy1NT43d3309fly9Pq2dv02NnzqbBjuKlmrKxjqrBirrZirrNlraxno6tdqrolnLEemrAesr4emrAin7Qdr7kjrbknjLYqh7MtgrUsj7wsi7Usj7gpqL5BlLk219nw29z30tT109L04uL35OP23t321dbyqqxesLJnr7hsr7lloK5bqKZlvKxquK1nnLIhqLkko7Uhn7YdrbshsLkoobQjmLEfh7UtmL8tkrwlfrErjrc1h7gqh7YoiLYuzdPk2dvw1tntz9Px4+L419j11Nb02dvvsLNos7Boqatgp65grK9mpadgqqxfqbFiqbYnqbcjpbcfqLchlq4bmrIZq7ggrLkikboriLAsh7Yhhbcog7UokLotd6srjLcr3+Dz3N7v3d712Njw09Xvws/j09jj3d/suatqqq1koqZemqlOtbBkv7FtrrBrs7BonLEhmq8itr0psb4jqrodp7Yis7wiorYgibgmi7gngLEkhLUpkbsqlrc0ibYth7Um1tf1vsXxvcrg09nv09f30tT3y9D03d74nKVVrKtjtK9nrLdjqrVks7dqp69epKxfpLcfr7wfobEknrMin7UeobQhqLckpLYko8E9lL0onb8uj7cwi7UwgLUhjrson8Mx1dby39/x39/03t710tTyyM7oydLl0dPxq6tfwLVprK9gqKZhp61cpKdbqqlfqqlko7QnnbMknrQhm7Ietb4ln7EkrbYmprUngLAphrIphbIshbUsj7ssjrkti7gsjrY32NvryNDnvsPyzM724+L53uD13t7219ruqatjrK5gsalmoKdZprJdubpusqxlpa1ZqbgknbIlpbUho7UgpLYlsLgmnrIgoLUgkrotoLw1mrsxk7orhbYji7UzjLcqibQtzdbo29332dv51df0zdTjv87k0tXy2d3xq7Nnu6xptK1kpq9bo6xYoaVdsatopq9fmk9hpk5Zs1BYpFNilU5fsFFYnUtVlUxd9rh6+rx9+sB/+sOB+bh6+LZ598GA+b975MN/0Llo4cR73MJ558mH6siG4cJ32b94aYsZf5khcHsWZX0TVn8bVHkdVXkna48TmlJboU1Ys1haq1NWrVFbnk9inlZrnFJd9r189rd6+Lx19bZ3+rp5+sF9+b589b+B38J99M2S0bxv5sN79dKV78mK8MqO68SEV4EnYXQ0d4gTaIoRZIYQaHYlYXYtT3MgrE9YtlNYsVVavFhUoExUnk5hoFNimUxZ+b16+sWB+Lt++71598WE+bl4+rp2+Lh40Llm48OE9tKT9c+Szr9ry7tr3sN22sFtY4gZY4UVdJUcZ4kZa5ISeYsXaJMSaocXolhnm1Feo1JfnEtZrk1OuFhcslJUpFRX+Lh/+rl2+cB/+bx5+b19+r569rF0+Ll53sN58MyM9MqU6cZ82L5l3sNy7cyP6MmIYnM5VXkgZYoVeYMecoIgTX0eUX8TY3Mom01XuFdbqE5Xmk1amlFcpk9esVdZrVJU9r2D9r9+9r15+LJ4+716+r96+cN79rt9071z4sV+9dGW8s2R986S9M+S9M+P075xTnchXnocW3wsZoUVbIgTbYcWcXklY4kaq1NVqk9ToE1WmVBhlU5bnVBhqVJao05T+8CA+ruB+beA+rp497l497yC+cGF+r6C5cV58c2P6caH99Sc2MV818Ju5cmC8c2PcJIbcYAibYYdZIYXZIcWaXwWdYQOZYcftFNWs1VOpExWr1Vfl05colFUp05Tq09T+Lh89ryA+b9/+cCA+b5/+Ld7+rp9+rl648KC8siY6caK2sOA3MJ+5MaHx7lq1rxuZIgdc5cZVmssWHkUZXctgoIYdoMYZHImnlJjm0xbsFZan05as1NbrFNVrE9Wn09b9759+bx6+rp8+rl++Ll++bZ39Lp+97t54sWF3sF17MmM3MGD5seG6ciG8MeJ38SCZ4EfdYwrX4QbZYcSZ4kTWn8eVX0hZYEa'
let source: HTMLCanvasElement | undefined
export function groundMaterialPreview() {
  if (source) return source
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 16
  const context = canvas.getContext('2d')!
  const preview = context.createImageData(canvas.width, canvas.height)
  const bytes = atob(pixels)
  for (let i = 0; i < bytes.length / 3; i++) {
    preview.data[i * 4] = bytes.charCodeAt(i * 3)
    preview.data[i * 4 + 1] = bytes.charCodeAt(i * 3 + 1)
    preview.data[i * 4 + 2] = bytes.charCodeAt(i * 3 + 2)
    preview.data[i * 4 + 3] = 255
  }
  context.putImageData(preview, 0, 0)
  source = canvas
  return canvas
}
