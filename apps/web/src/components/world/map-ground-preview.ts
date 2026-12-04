// Eight samples per axis from each painted regional-ground-v07 material.
// This synchronous first-paint mip uses the same colours and phase as the full sheet.
const regionalPixels =
  'mKQvlZ8psrAnsrcura4ssbArpak1lqAsn8s2k8M1ksA9lsUwjcEtkMI2lsQxoMku2Nv12d723+H10dHK1dCs393c293k5OT2yLBZxqxSn56Tqa7Aw8LPwL/QsqmYxbKCr648s7cvsbUoubgyvLBT18ONqrI0oa02ps4xpc4wlMQuk8U6qNI8pdA2nMg4lcQ2xtDiy9Xw6ur37urt7uv26+r34OLxz9TeurStwapkqZ5xoqe+l6HAo6Ssu62Yva6JtLU+vbhPq6pIvrcfwLomlZ8qlqUrq7Axi70whLc3q9BBos06nMo4nco3irs9jcAywMKX09rx0trz0Nfz6un47Ov33t3Zx8WTnp+Xvq1ly7yYuLnItbS4srK6tLXJpKe1p7IysLAlp7AgsrQfpKgrk6sku70zu7pKm8U/hro0i74zos04jcA1lMU0oMsznMg1ysifwMi+rcXfssjo3+P38/D57+344d/dta2Lqq22qa/IubzRv8DSxb20urGfv65zsrY2n6wwqq4np7UinqwqmJ8vqqYwurY6o8w8rNIws9c3qdA5mMgyir8rfbcwl8FC6en21tvdv8Wt19zs5Ob35uf30Njz2N3zwbF2rqmUoai7u77RwLmxzrRZ3rk4w61WmKorqqkuzL17y7mBr60xr60+vLw0pbMvjsAzncotlME2k8E5jL86nsdClsUwi74z5OTx7uz20c61v76Ix8/UydXwvM7p2+Dxt7vNsbXIsrGwp6y8rqeIuqpzsqd8rK+8pqowsrNEurg+uK9LsqsppKEtqakss7M6k787ibsyhrsznss5s9c+ir4xkMIwnMY34+Hb3tzR0M6u7Ov36ur43eL13d7i09G6sLTGrq2ttK6fxrJkw6xQv61ruq+YtLO9pqg/lKgqpqkisrElr64qs7Yun6YysKpIjLs2jL40jcAvjcAwlcUxir4ymcUvkL8v4eL2z9b02d315OPt5OHa4N7czsyu6efztad4vK97s6mCpqq1uLe9vbvHuauLvKhyzYZn1Zx3xoJhw3NTzn5KxoVMwIlxw4tz+Lh8+bt9+bF09bBz+LZ7+bR6+LaA97V9pcNxr8lyqMZ/vr6B1cV/u8h7qsKBr756mL1smrphpdBNl8lHisFLi8RZf8RzjcFqxItsx3dZ0Hxb1YxqxYtt05dY05trxpFv+b9797d3+8KE+LmA9K54+8KB+saH+8KAvsRfmsFRi7ZGqr5rw79xrblux7Ju1rt2h7Vgm7lqlsVRrNZPrdZIjL5Gf6dqjLFq1ZFZ2KCEuoZxu5OCtot2wIBY4IU22otC+LR0/MB++7x5+bZ7+8eL+r188a5z+LR0pMNylLxntqVlw7ppnrxpubZu7bR8wbt2mMVPdbp2ecODk8pfo89Vlb9Qm79VncNQzJZ8xI91u4RuvXxjvolbzJZu1IxdyoZl+b6D+bmC+rZ797F6+bV6+cF++cGB+Lp/q8N/mLhu1LFx17Jz2rqCy8OC6c2b3temnMlGjrxzg7dvjcBLqtJGrNREuN5Tq9VIzXxNzn9Z0YZlvXlfyopuxYx0yHxe1oBX8qty8ahz86h0+biB+8aK+rt5+K9w9q11urt3t71k0rRt3bds2Mp99N2s++G+4s6fkrVpn7l5pcZmkcRMgrtTiMhtdsB9j7thwYppxJR5snpm0oVi4Zt23bOaypqCuXpi97V2+bZ9+r2E+8SG+rV0+758+L+B+rt5472C57R42MB+nLhhs8R1yMqO+d607dmthb52iMJZjLlMl8VElsVHfbM7h79Bi7Bpwo1t0ZdltYt5t4dy0pdnypZ3q3FcuoBn+LuB9byG+L+B+757+8SE+cCA+sKE+b6C4MSHqL9xqLxpysqN8t+2+t+9/ObI9d20fq9Vf7paksBJrNRHl8ZFk7F0la5zhrBYx4BZ1o5S0oFR0XpJzHhJzIRRxYxyxYdr+Lp/9bN5+bV6+r2A+8KB97p69bJ7+bd+psFwrb1qxcuI186f6dOi49yu4Nmrz82TkrlelLZgksNGksVPhcVifsJtf7dsmMZY'
const privatePixels =
  'NKiQOquMOamUNqqWub/WvMPYyMvhvsTZitPTec/WeMzSfM3QN6uKOquTOrCIPqeWv8bbv8TbvMPYucDVcsjOitbZftHXesvRMauQOaycMKqRN6mTzM7jvsTZvMLYycvhhM/Ses/VfczRhdDRNKmUPa6YOKiPNqmYvsbbuMDXu8LYwcXafMzRes7Sfc3PhtLTo7Hhprnhl7bdpbPh869e8rBm8atZ8apSwpnjxJTkvITeuIbcn67YmLjho7Lcn7Td76dV87Jr86xT8q5btYbftoXdxY3ltYDeobHfqb3inLrfmazb87Fi97dk8atc9LRowZLkxZneuILewI/gpbPepLjeoLLgobPe8bBq8rBj8q1X8qpVtIHguH/awpTgtYHh'
const previews: Partial<Record<'regional' | 'private', HTMLCanvasElement>> = {}

export function groundMaterialPreview(privateRealm = false) {
  const key = privateRealm ? 'private' : 'regional'
  const loaded = previews[key]
  if (loaded) return loaded
  const canvas = document.createElement('canvas')
  canvas.width = privateRealm ? 12 : 32
  canvas.height = privateRealm ? 8 : 16
  const context = canvas.getContext('2d')!
  const preview = context.createImageData(canvas.width, canvas.height)
  const bytes = atob(privateRealm ? privatePixels : regionalPixels)
  for (let i = 0; i < bytes.length / 3; i++) {
    preview.data[i * 4] = bytes.charCodeAt(i * 3)
    preview.data[i * 4 + 1] = bytes.charCodeAt(i * 3 + 1)
    preview.data[i * 4 + 2] = bytes.charCodeAt(i * 3 + 2)
    preview.data[i * 4 + 3] = 255
  }
  context.putImageData(preview, 0, 0)
  previews[key] = canvas
  return canvas
}
