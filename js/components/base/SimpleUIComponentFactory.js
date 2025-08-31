/**
 * 简化的UI组件工厂类
 * 移除过度抽象，专注于组件创建
 */
class SimpleUIComponentFactory {
    constructor() {
        // 组件注册表
        this.components = new Map();
        // 简化：移除复杂的实例缓存，只保留必要的引用
        this.instances = new Map();
    }
    
    /**
     * 注册组件
     * @param {string} type 组件类型
     * @param {class} componentClass 组件类
     */
    registerComponent(type, componentClass) {
        this.components.set(type, componentClass);
    }
    
    /**
     * 检查组件类型是否已注册
     * @param {string} type 组件类型
     * @returns {boolean}
     */
    isRegistered(type) {
        return this.components.has(type);
    }
    
    /**
     * 创建组件实例 - 简化版本
     * @param {string} type 组件类型
     * @param {Object} config 组件配置
     * @returns {UIComponent} 组件实例
     */
    createComponent(type, config = {}) {
        const ComponentClass = this.components.get(type);
        
        if (!ComponentClass) {
            throw new Error(`Component type ${type} not registered`);
        }

        try {
            const instance = new ComponentClass(config);
            
            // 只缓存明确需要的实例
            if (config.cache && instance.id) {
                this.instances.set(instance.id, instance);
            }

            // 调用初始化方法（如果存在）
            if (typeof instance.initialize === 'function') {
                instance.initialize();
            }
        
            return instance;
        } catch (error) {
            throw new Error(`Failed to create component ${type}: ${error.message}`);
        }
    }
    
    /**
     * 获取缓存的组件实例
     * @param {string} componentId 组件ID
     * @returns {UIComponent|null}
     */
    getComponent(componentId) {
        return this.instances.get(componentId) || null;
    }
    
    /**
     * 销毁组件实例
     * @param {string} componentId 组件ID
     */
    destroyComponent(componentId) {
        const instance = this.instances.get(componentId);
        
        if (instance && typeof instance.destroy === 'function') {
            instance.destroy();
        }
        
        this.instances.delete(componentId);
    }
}

