import { Container, ContainerArgs, Label, NumericInput, VectorInput } from '@playcanvas/pcui';
import { Quat, Vec3 } from 'playcanvas';

import { Events } from '../events';
import { localize } from './localization';
import { Pivot } from '../pivot';

const v = new Vec3();

class Transform extends Container {
    // 经纬度转换常量
    private static metersPerDegLat = 111320; // 近似值
    private static origin = { lon: 115, lat: 36 };
    private static metersPerDegLon = Transform.metersPerDegLat * Math.cos(Transform.origin.lat * Math.PI / 180);

    // 更新原点并重新计算转换系数
    private static updateOrigin(lon: number, lat: number) {
        Transform.origin = { lon, lat };
        Transform.metersPerDegLon = Transform.metersPerDegLat * Math.cos(lat * Math.PI / 180);
        // 持久化到localStorage
        localStorage.setItem('supersplat_origin', JSON.stringify(Transform.origin));
    }

    // 从localStorage加载原点
    private static loadOrigin() {
        const saved = localStorage.getItem('supersplat_origin');
        if (saved) {
            try {
                const origin = JSON.parse(saved);
                Transform.updateOrigin(origin.lon, origin.lat);
            } catch (e) {
                console.warn('Failed to load saved origin, using default');
            }
        }
    }

    // 经纬度 -> (x, z) 坐标转换
    private static lonLatToXZ(lon: number, lat: number) {
        const dLon = lon - Transform.origin.lon;
        const dLat = lat - Transform.origin.lat;
        return {
            x: dLon * Transform.metersPerDegLon,
            z: dLat * Transform.metersPerDegLat
        };
    }

    // (x, z) -> 经纬度坐标转换
    private static xzToLonLat(x: number, z: number) {
        return {
            lon: Transform.origin.lon + x / Transform.metersPerDegLon,
            lat: Transform.origin.lat + z / Transform.metersPerDegLat
        };
    }
    constructor(events: Events, args: ContainerArgs = {}) {
        args = {
            ...args,
            id: 'transform'
        };

        super(args);

         // 加载保存的原点
        Transform.loadOrigin();

        const axis = new Container({
            class: 'transform-row'
        });

        const axisLabel = new Label({
            class: 'transform-label',
            text: ''
        });

        const xLabel = new Label({
            class: ['transform-expand', 'transform-label', 'transform-axis-label'],
            text: 'x'
        });

        const yLabel = new Label({
            class: ['transform-expand', 'transform-label', 'transform-axis-label'],
            text: 'y'
        });

        const zLabel = new Label({
            class: ['transform-expand', 'transform-label', 'transform-axis-label'],
            text: 'z'
        });

        axis.append(axisLabel);
        axis.append(xLabel);
        axis.append(yLabel);
        axis.append(zLabel);

        // position
        const position = new Container({
            class: 'transform-row'
        });

        const positionLabel = new Label({
            class: 'transform-label',
            text: localize('position')
        });

        const positionVector = new VectorInput({
            class: 'transform-expand',
            precision: 3,
            dimensions: 3,
            value: [0, 0, 0],
            enabled: false
        });

        position.append(positionLabel);
        position.append(positionVector);

        // rotation
        const rotation = new Container({
            class: 'transform-row'
        });

        const rotationLabel = new Label({
            class: 'transform-label',
            text: localize('rotation')
        });

        const rotationVector = new VectorInput({
            class: 'transform-expand',
            precision: 2,
            dimensions: 3,
            value: [0, 0, 0],
            enabled: false
        });

        rotation.append(rotationLabel);
        rotation.append(rotationVector);

        // scale
        const scale = new Container({
            class: 'transform-row'
        });

        const scaleLabel = new Label({
            class: 'transform-label',
            text: localize('scale')
        });

        const scaleInput = new NumericInput({
            class: 'transform-expand',
            precision: 3,
            value: 1,
            min: 0.001,
            max: 10000,
            enabled: false
        });

        scale.append(scaleLabel);
        scale.append(scaleInput);

        // lonlat
        const lonlat = new Container({
            class: 'transform-row'
        });

        const lonlatLabel = new Label({
            class: 'transform-label',
            text: localize('lonlat')
        });

        const lonlatVector = new VectorInput({
            class: 'transform-expand',
            precision: 10,
            dimensions: 2,
            value: [0, 0],
            enabled: false
        });

        lonlat.append(lonlatLabel);
        lonlat.append(lonlatVector);

        // zerolonlat
        const zerolonlat = new Container({
            class: 'transform-row'
        });

        const zerolonlatLabel = new Label({
            class: 'transform-label',
            text: localize('zerolonlat')
        });

        const zerolonlatVector = new VectorInput({
            class: 'transform-expand',
            precision: 10,
            dimensions: 2,
            value: [Transform.origin.lon, Transform.origin.lat],
            enabled: true
        });

        zerolonlat.append(zerolonlatLabel);
        zerolonlat.append(zerolonlatVector);

        // 分割线
        const separator = new Container({
            class: 'transform-separator'
        });
    

        this.append(axis);
        this.append(position);
        this.append(rotation);
        this.append(scale);
        this.append(lonlat);
        this.append(separator);
        this.append(zerolonlat);



        const toArray = (v: Vec3) => {
            return [v.x, v.y, v.z];
        };

        let uiUpdating = false;
        let mouseUpdating = false;

        // update UI with pivot
        const updateUI = (pivot: Pivot) => {
            uiUpdating = true;
            const transform = pivot.transform;
            transform.rotation.getEulerAngles(v);
            positionVector.value = toArray(transform.position);
            rotationVector.value = toArray(v);
            scaleInput.value = transform.scale.x;
            
            // 同步更新经纬度
            const currentPos = { x: transform.position.x, z: transform.position.z };
            const lngLat = Transform.xzToLonLat(currentPos.x, currentPos.z);
            lonlatVector.value = [lngLat.lon, lngLat.lat];
            
            uiUpdating = false;
        };

        // update pivot with UI
        const updatePivot = (pivot: Pivot) => {
            const p = positionVector.value;
            const r = rotationVector.value;
            const q = new Quat().setFromEulerAngles(r[0], r[1], r[2]);
            const s = scaleInput.value;

            if (q.w < 0) {
                q.mulScalar(-1);
            }

            pivot.moveTRS(new Vec3(p[0], p[1], p[2]), q, new Vec3(s, s, s));
        };

        // handle a change in the UI state
        const change = () => {
            if (!uiUpdating) {
                const pivot = events.invoke('pivot') as Pivot;
                if (mouseUpdating) {
                    updatePivot(pivot);
                } else {
                    pivot.start();
                    updatePivot(pivot);
                    pivot.end();
                }
            }
        };
        
        // 处理经纬度变化
        const lonlatChange = () => {
            if (!uiUpdating) {
                const currentLonLat = { lon: lonlatVector.value[0], lat: lonlatVector.value[1] };
                
                // 经纬度变化了，更新position
                const xz = Transform.lonLatToXZ(currentLonLat.lon, currentLonLat.lat);
                
                uiUpdating = true;
                const currentPos = positionVector.value;
                positionVector.value = [xz.x, currentPos[1], xz.z];
                uiUpdating = false;
                
                // 更新pivot
                const pivot = events.invoke('pivot') as Pivot;
                if (mouseUpdating) {
                    updatePivot(pivot);
                } else {
                    pivot.start();
                    updatePivot(pivot);
                    pivot.end();
                }
            }
        };
        
        // 处理position变化
        const positionChange = () => {
            if (!uiUpdating) {
                const currentPos = { x: positionVector.value[0], z: positionVector.value[2] };
                
                // position变化了，更新经纬度
                const lngLat = Transform.xzToLonLat(currentPos.x, currentPos.z);
                
                uiUpdating = true;
                lonlatVector.value = [lngLat.lon, lngLat.lat];
                uiUpdating = false;
                
                // 继续原有的change逻辑
                change();
            }
        };
        
        // 处理原点变化
        const zerolonlatChange = () => {
            if (!uiUpdating) {
                const newOrigin = { lon: zerolonlatVector.value[0], lat: zerolonlatVector.value[1] };
                Transform.updateOrigin(newOrigin.lon, newOrigin.lat);
                
                // 重新计算当前经纬度对应的position
                const currentLonLat = { lon: lonlatVector.value[0], lat: lonlatVector.value[1] };
                const newPosition = Transform.lonLatToXZ(currentLonLat.lon, currentLonLat.lat);
                
                uiUpdating = true;
                positionVector.value = [newPosition.x, positionVector.value[1], newPosition.z];
                uiUpdating = false;
                
                // 更新pivot
                const pivot = events.invoke('pivot') as Pivot;
                pivot.start();
                updatePivot(pivot);
                pivot.end();
            }
        };

        const mousedown = () => {
            mouseUpdating = true;
            const pivot = events.invoke('pivot') as Pivot;
            pivot.start();
        };

        const mouseup = () => {
            const pivot = events.invoke('pivot') as Pivot;
            updatePivot(pivot);
            mouseUpdating = false;
            pivot.end();
        };

        // 为position添加特殊的change处理
        positionVector.inputs.forEach((input) => {
            input.on('change', positionChange);
            input.on('slider:mousedown', mousedown);
            input.on('slider:mouseup', mouseup);
        });
        
        // 为rotation和scale保持原有的change处理
        [rotationVector.inputs, scaleInput].flat().forEach((input) => {
            input.on('change', change);
            input.on('slider:mousedown', mousedown);
            input.on('slider:mouseup', mouseup);
        });
        
        // 为经纬度添加change处理
        lonlatVector.inputs.forEach((input) => {
            input.on('change', lonlatChange);
            input.on('slider:mousedown', mousedown);
            input.on('slider:mouseup', mouseup);
        });
        
        // 为原点经纬度添加change处理
        zerolonlatVector.inputs.forEach((input) => {
            input.on('change', zerolonlatChange);
        });

        // toggle ui availability based on selection
        events.on('selection.changed', (selection) => {
            positionVector.enabled = rotationVector.enabled = scaleInput.enabled = lonlatVector.enabled = !!selection;
        });

        events.on('pivot.placed', (pivot: Pivot) => {
            updateUI(pivot);
        });

        events.on('pivot.moved', (pivot: Pivot) => {
            if (!mouseUpdating) {
                updateUI(pivot);
            }
        });

        events.on('pivot.ended', (pivot: Pivot) => {
            updateUI(pivot);
        });
    }
}

export { Transform };
