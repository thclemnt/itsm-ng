import { h, render } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { batch, useComputed, useSignal } from '@preact/signals';

(function (window, document) {
  const rootDoc = (window.CFG_GLPI && window.CFG_GLPI.root_doc) ? window.CFG_GLPI.root_doc : '';
  const endpoint = rootDoc + '/ajax/v2/displaypreferences.php';

  const fetchJson = (data, signal) => {
    const formData = new FormData();
    const csrf = document.querySelector('meta[property="glpi:csrf_token"]');
    if (csrf && csrf.content) {
      formData.append('_glpi_csrf_token', csrf.content);
    }
    Object.entries(data).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        value.forEach((entry) => formData.append(key + '[]', entry));
      } else if (value !== undefined && value !== null) {
        formData.append(key, value);
      }
    });

    return fetch(endpoint, {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
      signal,
    }).then((res) => res.json());
  };

  const createModal = () => {
    let modal = document.getElementById('display-preferences-modal');
    if (modal) {
      return modal;
    }

    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
            <div class="modal fade" id="display-preferences-modal" tabindex="-1" aria-labelledby="display-preferences-title" aria-hidden="true">
                <div class="modal-dialog modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title" id="display-preferences-title"></h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body overflow-x-hidden">
                            <div id="display-preferences-modal-content"></div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">${window.__('Close')}</button>
                            <button type="button" class="btn btn-primary" id="display-preferences-save">${window.__('Save')}</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    document.body.appendChild(wrapper.firstElementChild);
    modal = document.getElementById('display-preferences-modal');
    modal.addEventListener('hidden.bs.modal', () => {
      render(null, modal.querySelector('#display-preferences-modal-content'));
    });
    return modal;
  };

  const groupAvailable = (available) => {
    const groups = new Map();
    available.forEach((item) => {
      const group = item.group || '';
      if (!groups.has(group)) {
        groups.set(group, []);
      }
      groups.get(group).push(item);
    });
    return Array.from(groups.entries());
  };

  const getSelectedList = (selected, locked) => {
    const normalized = Array.from(new Set(selected.map((id) => Number(id)).filter((id) => !Number.isNaN(id))));
    return [...locked, ...normalized.filter((id) => !locked.includes(id))];
  };

  const DisplayPreferencesApp = ({ itemtype, initialView, onSaved }) => {
    const loading = useSignal(true);
    const view = useSignal(initialView);
    const data = useSignal(null);
    const selected = useSignal([]);
    const available = useSignal([]);
    const locked = useSignal([]);
    const noremove = useSignal([]);
    const labels = useSignal({});
    const saving = useSignal(false);
    const message = useSignal(null);
    const showDeleteModal = useSignal(false);
    const selectedColumnToAdd = useSignal('');
    const loadRequest = useRef();
    const gridRef = useRef(null);
    const gridApi = useRef(null);

    const syncGridWidgets = () => {
      const currentData = data.value;
      if (!gridApi.current || !gridRef.current || !currentData) {
        return;
      }
      if (view.value === 'personal' && !currentData.has_personal) {
        return;
      }
      const items = Array.from(gridRef.current.querySelectorAll('.grid-stack-item'));

      gridApi.current.engine.nodes.slice().forEach((node) => {
        const id = node.el.getAttribute('data-column-id');
        if (!items.find((item) => item.getAttribute('data-column-id') === id)) {
          gridApi.current.removeWidget(node.el, false);
        }
      });

      items.forEach((item, index) => {
        if (!item.gridstackNode) {
          gridApi.current.makeWidget(item);
        }
        gridApi.current.update(item, { x: 0, y: index, w: 1, h: 1 });
      });

      const lockedSet = new Set(locked.value);
      items.forEach((item) => {
        const id = Number(item.getAttribute('data-column-id'));
        gridApi.current.movable(item, !lockedSet.has(id));
      });

      gridApi.current.compact();
    };

    const load = (targetView, defaultIfNoPersonal = false) => {
      if (loadRequest.current === null) {
        return;
      }
      loadRequest.current?.abort();
      const request = new AbortController();
      loadRequest.current = request;
      batch(() => {
        loading.value = true;
        message.value = null;
      });
      fetchJson({
        action: 'load',
        itemtype,
        view: targetView,
        default_if_no_personal: defaultIfNoPersonal ? 1 : 0
      }, request.signal)
        .then((result) => {
          if (request.signal.aborted) {
            return;
          }
          if (!result.success) {
            message.value = { type: 'danger', text: result.message || 'Error' };
            return;
          }
          const selectedList = getSelectedList(result.selected || [], result.locked || []);
          batch(() => {
            data.value = result;
            view.value = result.view || targetView;
            selected.value = selectedList;
            available.value = result.available || [];
            locked.value = result.locked || [];
            noremove.value = result.noremove || [];
            labels.value = result.labels || {};
          });
        })
        .catch(() => {
          if (!request.signal.aborted) {
            message.value = { type: 'danger', text: 'Unable to load preferences.' };
          }
        })
        .finally(() => {
          if (!request.signal.aborted) {
            loading.value = false;
          }
        });
    };

    useEffect(() => {
      loadRequest.current = undefined;
      load(initialView, true);
      return () => {
        loadRequest.current?.abort();
        loadRequest.current = null;
      };
    }, [initialView, itemtype]);

    const handleViewChange = (targetView) => {
      if (!saving.value && (loading.value || targetView !== view.value)) {
        load(targetView);
      }
    };

    useEffect(() => {
            const currentData = data.value;
            if (!gridRef.current || !window.GridStack || !currentData) {
                return;
            }
            const canRender = selected.value.length > 0 && !(view.value === 'personal' && !currentData.has_personal);
      if (!canRender) {
        if (gridApi.current) {
          gridApi.current.off('change');
          gridApi.current.destroy(false);
          gridApi.current = null;
        }
        return;
      }
      if (gridApi.current) {
        gridApi.current.off('change');
        gridApi.current.destroy(false);
        gridApi.current = null;
      }

            const onChange = () => {
                if (!gridApi.current || !gridApi.current.engine) {
                    return;
                }
                const nodes = gridApi.current.engine.nodes.slice().sort((a, b) => a.y - b.y);
        const order = nodes.map((node) => Number(node.el.getAttribute('data-column-id')));
        const normalized = order.filter((id) => !Number.isNaN(id));
        const lockedIds = locked.value.filter((id) => normalized.includes(id));
        const rest = normalized.filter((id) => !lockedIds.includes(id));
        const merged = [...lockedIds, ...rest];
                gridApi.current.compact('list');
                if (merged.length && merged.every((id, index) => selected.value[index] === id)) {
                    return;
                }
                selected.value = merged;
            };

            gridApi.current = window.GridStack.init({
                column: 1,
                cellHeight: 42,
                float: false,
                disableOneColumnMode: true,
                margin: 3,
                layout: 'list',
                draggable: {
                    handle: '.grid-stack-item-content',
                    appendTo: 'body',
                    scroll: true,
                },
                disableResize: true,
            }, gridRef.current);

            if (gridApi.current) {
                gridApi.current.on('change', onChange);
                requestAnimationFrame(syncGridWidgets);
            }

      return () => {
        if (gridApi.current) {
          gridApi.current.off('change', onChange);
          gridApi.current.destroy(false);
          gridApi.current = null;
        }
      };
    }, [data.value, selected.value.length, view.value, itemtype, locked.value]);

    useEffect(() => {
      syncGridWidgets();
    }, [selected.value, locked.value, noremove.value, view.value, itemtype, data.value]);

    const handleRemove = (id) => {
      if (locked.value.includes(id) || noremove.value.includes(id)) {
        return;
      }
      selected.value = selected.value.filter((entry) => entry !== id);
    };

    const handleAdd = () => {
      const value = Number(selectedColumnToAdd.value);
      if (!value) {
        return;
      }
      if (!selected.value.includes(value)) {
        selected.value = [...selected.value, value];
      }
      selectedColumnToAdd.value = '';
    };

    const handleSave = () => {
      if (view.value === 'personal' && data.value && !data.value.has_personal) {
        message.value = { type: 'danger', text: window.__('Create a personal view before saving.') };
        return;
      }
      batch(() => {
        saving.value = true;
        message.value = null;
      });
      fetchJson({
        action: 'save',
        itemtype,
        view: view.value,
        order: selected.value.filter((id) => !locked.value.includes(id))
      })
        .then((result) => {
          if (!result.success) {
            message.value = { type: 'danger', text: result.message || window.__('Error') };
            return;
          }
          message.value = { type: 'success', text: window.__('Saved') };
          if (typeof onSaved === 'function') {
            onSaved();
          }
        })
        .catch(() => {
          message.value = { type: 'danger', text: window.__('Unable to save preferences.') };
        })
        .finally(() => {
          saving.value = false;
        });
    };

    const handleActivatePersonal = () => {
      saving.value = true;
      fetchJson({ action: 'activate_personal', itemtype })
        .then((result) => {
          if (!result.success) {
            message.value = { type: 'danger', text: result.message || window.__('Error') };
            return;
          }
          message.value = { type: 'success', text: window.__('Personal view created') };
          load('personal');
        })
        .catch(() => {
          message.value = { type: 'danger', text: window.__('Unable to create personal view.') };
        })
        .finally(() => {
          saving.value = false;
        });
    };

    const handleDeletePersonal = () => {
      showDeleteModal.value = true;
    };

    const handleConfirmDelete = () => {
      batch(() => {
        showDeleteModal.value = false;
        saving.value = true;
      });
      fetchJson({ action: 'delete_personal', itemtype })
        .then((result) => {
          if (!result.success) {
            message.value = { type: 'danger', text: result.message || window.__('Error') };
            return;
          }
          message.value = { type: 'success', text: window.__('Personal view deleted') };
          load('global');
        })
        .catch(() => {
          message.value = { type: 'danger', text: window.__('Unable to delete personal view.') };
        })
        .finally(() => {
          saving.value = false;
        });
    };

    const addable = useComputed(() => available.value.filter((item) => !selected.value.includes(item.id)));
    const canAdd = addable.value.length > 0;

    if (!data.value) {
      return loading.value ? null : <div class="alert alert-danger">{window.__('Unable to load preferences')}</div>;
    }

    const showEditor = !(view.value === 'personal' && !data.value.has_personal);

    const groupOf = (id) => {
      const option = available.value.find((item) => Number(item.id) === Number(id));
      return option && option.group ? option.group : '';
    };
    const seenLabels = new Set();
    const duplicateLabels = new Set();
    selected.value.forEach((id) => {
      const label = labels.value[id] || id;
      if (seenLabels.has(label)) {
        duplicateLabels.add(label);
      }
      seenLabels.add(label);
    });

    return (
      <div class="display-preferences">
        {data.value.can_personal || data.value.can_global ? (
          <div class="dp-toolbar">
            <div class="btn-group dp-views" role="group">
              {data.value.can_personal ? (
                <button
                  type="button"
                  class={'btn' + (view.value === 'personal' ? ' active' : '')}
                  aria-pressed={view.value === 'personal'}
                  onClick={() => handleViewChange('personal')}
                >
                  {window.__('Personal View')}
                </button>
              ) : ''}
              {data.value.can_global ? (
                <button
                  type="button"
                  class={'btn' + (view.value === 'global' ? ' active' : '')}
                  aria-pressed={view.value === 'global'}
                  onClick={() => handleViewChange('global')}
                >
                  {window.__('Global View')}
                </button>
              ) : ''}
            </div>
            {view.value === 'personal' && data.value.has_personal ? (
              <button
                type="button"
                class="dp-delete"
                onClick={handleDeletePersonal}
                disabled={saving.value || loading.value}
              >
                {window.__('Delete personal view')}
              </button>
            ) : ''}
          </div>
        ) : ''}

        {view.value === 'personal' && !data.value.has_personal ? (
          <div class="dp-empty">
            <p>{window.__('No personal criteria. Create personal parameters?')}</p>
            <button
              type="button"
              class="btn btn-primary"
              onClick={handleActivatePersonal}
              disabled={saving.value || loading.value}
            >
              {window.__('Create')}
            </button>
          </div>
        ) : ''}

        {message.value ? <div class={'alert alert-' + message.value.type}>{message.value.text}</div> : ''}

        {showEditor ? (
          <div>
            <div class="dp-head">
              {window.__('Selected columns')}
              <span class="dp-count">{selected.value.length}</span>
            </div>
            <div class="grid-stack dp-columns" ref={gridRef}>
              {selected.value.map((id, index) => {
                const label = labels.value[id] || id;
                const isLocked = locked.value.includes(id);
                const isNoRemove = noremove.value.includes(id);
                // same label twice (e.g. "Name" of the item and of its OS): show the option group
                const group = duplicateLabels.has(label) ? groupOf(id) : '';

                return (
                  <div
                    key={id}
                    class="grid-stack-item"
                    data-column-id={id}
                    data-locked={isLocked}
                    gs-x="0"
                    gs-y={index}
                    gs-w="1"
                    gs-h="1"
                  >
                    <div class={'grid-stack-item-content dp-row' + (isLocked ? ' is-locked' : '')}>
                      <i class="fas fa-grip-vertical dp-grip" aria-hidden="true"></i>
                      <span class="dp-label">
                        {label}
                        {group ? <span class="dp-group">{group}</span> : ''}
                      </span>
                      {isLocked ? (
                        <span class="dp-lock"><i class="fas fa-lock" aria-hidden="true"></i></span>
                      ) : (
                        isNoRemove ? (
                          <span class="dp-required">{window.__('Required')}</span>
                        ) : (
                          <button type="button" class="dp-remove" aria-label={window.__('Delete')} title={window.__('Delete')} onClick={() => handleRemove(id)}>
                            <i class="fas fa-times" aria-hidden="true"></i>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div class="input-group dp-add">
              <select
                class="form-select"
                value={selectedColumnToAdd.value}
                onChange={(e) => { selectedColumnToAdd.value = e.target.value; }}
                disabled={!canAdd}
                aria-label={window.__('Choose a column')}
              >
                <option value="">{window.__('Choose a column')}</option>
                {groupAvailable(addable.value).map(([group, items]) => {
                  if (!group) {
                    return items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>);
                  }
                  return (
                    <optgroup key={group} label={group}>
                      {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </optgroup>
                  );
                })}
              </select>
              <button
                type="button"
                class="btn btn-primary"
                onClick={handleAdd}
                disabled={!canAdd || !selectedColumnToAdd.value}
                aria-label={window.__('Add')}
              >
                <i class="fas fa-plus" aria-hidden="true"></i>
              </button>
            </div>
            <div class="d-none" id="display-preferences-save-hook">
              <button type="button" onClick={handleSave} disabled={saving.value || loading.value}>{window.__('Save')}</button>
            </div>
          </div>
        ) : ''}
        {showDeleteModal.value ? (
          <div class="modal fade show" style="display: block; background-color: rgba(0,0,0,0.5);" tabindex="-1">
            <div class="modal-dialog modal-dialog-centered">
              <div class="modal-content">
                <div class="modal-header">
                  <h5 class="modal-title">{window.__('Delete personal view')}</h5>
                  <button type="button" class="btn-close" onClick={() => { showDeleteModal.value = false; }} aria-label="Close"></button>
                </div>
                <div class="modal-body">
                  <p>{window.__('Are you sure you want to delete your personal view and revert to the global view?')}</p>
                </div>
                <div class="modal-footer">
                  <button type="button" class="btn btn-secondary" onClick={() => { showDeleteModal.value = false; }}>{window.__('Cancel')}</button>
                  <button type="button" class="btn btn-danger" onClick={handleConfirmDelete}>{window.__('Delete')}</button>
                </div>
              </div>
            </div>
          </div>
        ) : ''}
      </div>
    );
  };

  const renderModalContent = (itemtype, initialView) => {
    const content = document.getElementById('display-preferences-modal-content');
    if (!content) {
      return;
    }
    render(null, content);
    render(
      <DisplayPreferencesApp
        itemtype={itemtype}
        initialView={initialView}
        onSaved={() => window.location.reload()}
      />,
      content
    );
  };

  const openModal = (itemtype) => {
    if (!itemtype) {
      return;
    }
    const modal = createModal();
    const title = modal.querySelector('#display-preferences-title');
    if (title) {
      title.textContent = window.__('Select default items to show');
    }
    const renderContent = () => renderModalContent(itemtype, 'personal');
    const instance = window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(modal) : null;
    if (instance) {
      modal.addEventListener('show.bs.modal', renderContent, { once: true });
      instance.show();
      // Bootstrap ignores show() while the modal is open or transitioning.
      modal.removeEventListener('show.bs.modal', renderContent);
    } else {
      modal.classList.add('show');
      modal.style.display = 'block';
      renderContent();
    }

    const saveButton = document.getElementById('display-preferences-save');
    if (saveButton) {
      saveButton.onclick = () => {
        const hook = document.querySelector('#display-preferences-save-hook button');
        if (hook) {
          hook.click();
        }
      };
    }
  };

  window.DisplayPreferences = {
    open: openModal,
  };
})(window, document);
