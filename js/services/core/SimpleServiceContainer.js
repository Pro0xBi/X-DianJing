/**
 * 简化的服务容器
 * 保留核心依赖注入功能，移除过度抽象
 */
class SimpleServiceContainer {
  constructor(eventManager) {
    this._eventManager = eventManager;
    this._services = new Map();
    this._factories = new Map();
    
    this._services.set('serviceContainer', this);
    if (eventManager) {
      this._services.set('eventManager', eventManager);
    }
  }
  
  /**
   * 注册服务 - 简化版本
   * @param {string} serviceId 服务ID
   * @param {*} implementation 服务实例或构造函数
   * @param {Object} options 选项
   */
  register(serviceId, implementation, options = {}) {
    const { dependencies = [] } = options;
    
    if (typeof implementation === 'function') {
      this._factories.set(serviceId, {
        constructor: implementation,
        dependencies,
        created: false
      });
    } else {
      this._services.set(serviceId, implementation);
    }
    
    return this;
  }
  
  /**
   * 获取服务实例
   * @param {string} serviceId 服务ID
   * @returns {*} 服务实例
   */
  get(serviceId) {
    if (this._services.has(serviceId)) {
      return this._services.get(serviceId);
    }
    
    if (this._factories.has(serviceId)) {
      const factory = this._factories.get(serviceId);
      
      if (factory.created) {
        return this._services.get(serviceId);
      }
      
      const deps = factory.dependencies.map(depId => {
        const dep = this.get(depId);
        if (!dep) {
          throw new Error(`[SimpleServiceContainer] FATAL: Dependency "${depId}" not found for service "${serviceId}". All dependencies must be registered before creating services.`);
        }
        return dep;
      });
      
      const instance = new factory.constructor(...deps);
      
      this._services.set(serviceId, instance);
      factory.created = true;
      
      return instance;
    }
    
    return null;
  }
  
  /**
   * 异步初始化服务（如果有initialize方法）
   * @param {string} serviceId 服务ID
   * @returns {Promise<*>} 初始化后的服务实例
   */
  async initialize(serviceId) {
    const instance = this.get(serviceId);
    
    if (!instance) {
      throw new Error(`Service "${serviceId}" not found`);
    }
    
    if (typeof instance.initialize === 'function') {
      await instance.initialize();
    }
    
    return instance;
  }
  
  /**
   * 检查服务是否已注册
   */
  has(serviceId) {
    return this._services.has(serviceId) || this._factories.has(serviceId);
  }
}

if (typeof module !== 'undefined') {
  module.exports = SimpleServiceContainer;
}