Component({
  properties: {
    open: { type: Boolean, value: false },
    doc: { type: Object, value: null as unknown as Record<string, unknown> },
  },

  methods: {
    onClose() {
      this.triggerEvent('close');
    },

    onJump() {
      const doc = this.properties.doc as { doc_id?: string } | null;
      if (doc && doc.doc_id) {
        this.triggerEvent('jump', { docId: doc.doc_id });
      }
    },

    noop() {
      // Prevent overlay click propagation
    },
  },
});
