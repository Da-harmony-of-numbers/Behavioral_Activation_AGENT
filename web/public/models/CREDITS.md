# 3D 모델 출처

이 폴더의 모델과 텍스처는 모두 [Kenney](https://kenney.nl)가 만들었고 **CC0 1.0**으로 공개했다. 출처를 밝힐 의무는 없지만 관리하기 쉽게 적어 둔다. 킷별 라이선스 원문은 각 폴더의 `License.txt`에 있다.

| 폴더 | 킷 |
| --- | --- |
| `car-kit` | Car Kit 3.1 |
| `castle-kit` | Castle Kit 2.0 |
| `city-kit-commercial` | City Kit Commercial 2.1 |
| `city-kit-industrial` | City Kit Industrial 1.0 |
| `city-kit-roads` | City Kit Roads 2.0 |
| `city-kit-suburban` | City Kit Suburban 2.0 |
| `cube-pets` | Cube Pets 2.0 |
| `fantasy-town-kit` | Fantasy Town Kit 2.0 |
| `mini-characters` | Mini Characters 1.0 |
| `space-kit` | Space Kit 2.0 |
| `space-station-kit` | Space Station Kit 1.0 |
| `survival-kit` | Survival Kit 2.0 |
| `train-kit` | Train Kit 1.1 |

kenney.nl이 자동 다운로드를 막고 있어서, Kenney의 폴더 구조와 라이선스 파일을 그대로 보관한 [series-ai/jam-ready-assets](https://github.com/series-ai/jam-ready-assets)의 `dbdbf701214eacc7c28423570991604854fc2038` 커밋에서 필요한 파일만 받았다. 모양은 원본 그대로이고, 색은 화면에서 셰이더로 맞춘다. 빨리 불러오려고 `mini-characters`와 `cube-pets`에서 쓰지 않는 애니메이션만 빼고 텍스처를 각 파일에 넣었다(`node scripts/slim-models.mjs`).
