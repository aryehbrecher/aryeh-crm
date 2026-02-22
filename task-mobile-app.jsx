/**
 * Task Mobile App - PWA for managing daily tasks on phone
 * Syncs with PostgreSQL CRM database
 * Can be installed as standalone app on iOS/Android
 */

import React, { useState, useEffect } from 'react';
import './task-mobile-app.css';

export default function TaskMobileApp() {
  const [tasks, setTasks] = useState([]);
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, pending, completed
  const [activeTab, setActiveTab] = useState('tasks'); // tasks, deals, today

  // Fetch tasks on load
  useEffect(() => {
    fetchTasks();
    fetchDeals();
    // Refresh every 5 minutes
    const interval = setInterval(() => {
      fetchTasks();
      fetchDeals();
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // API: Get all tasks
  async function fetchTasks() {
    try {
      const response = await fetch('/api/tasks');
      const data = await response.json();
      setTasks(data || []);
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
    } finally {
      setLoading(false);
    }
  }

  // API: Get all deals with needs
  async function fetchDeals() {
    try {
      const response = await fetch('/api/deals');
      const data = await response.json();
      setDeals(data || []);
    } catch (error) {
      console.error('Failed to fetch deals:', error);
    }
  }

  // Mark task as complete
  async function completeTask(taskId) {
    try {
      await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: true })
      });
      fetchTasks();
    } catch (error) {
      console.error('Failed to complete task:', error);
    }
  }

  // Filter tasks
  const filteredTasks = tasks.filter(t => {
    if (filter === 'pending') return !t.completed;
    if (filter === 'completed') return t.completed;
    return true;
  });

  // Get active deals (not closed)
  const activeDealNeeds = deals
    .filter(d => d.status !== 'closed')
    .flatMap(deal => ({
      deal_id: deal.id,
      borrower: deal.borrower_name || 'N/A',
      stage: deal.status,
      needs: deal.deal_needs || []
    }));

  // Get today's priority tasks
  const todaysTasks = filteredTasks
    .filter(t => {
      if (!t.due_date) return false;
      const today = new Date().toDateString();
      return new Date(t.due_date).toDateString() === today;
    })
    .sort((a, b) => {
      const priorityOrder = { high: 1, medium: 2, low: 3 };
      return (priorityOrder[a.priority] || 3) - (priorityOrder[b.priority] || 3);
    });

  return (
    <div className="task-mobile-app">
      {/* Header */}
      <div className="app-header">
        <h1>📋 Tasks</h1>
        <div className="header-stats">
          <div className="stat">
            <span className="stat-number">{filteredTasks.filter(t => !t.completed).length}</span>
            <span className="stat-label">Pending</span>
          </div>
          <div className="stat">
            <span className="stat-number">{todaysTasks.length}</span>
            <span className="stat-label">Today</span>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="tab-nav">
        <button 
          className={`tab ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          ✓ Tasks
        </button>
        <button 
          className={`tab ${activeTab === 'deals' ? 'active' : ''}`}
          onClick={() => setActiveTab('deals')}
        >
          💼 Deals
        </button>
        <button 
          className={`tab ${activeTab === 'today' ? 'active' : ''}`}
          onClick={() => setActiveTab('today')}
        >
          ⭐ Today
        </button>
      </div>

      {/* Tasks Tab */}
      {activeTab === 'tasks' && (
        <div className="tab-content">
          {/* Filter Buttons */}
          <div className="filter-buttons">
            <button 
              className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All ({filteredTasks.length})
            </button>
            <button 
              className={`filter-btn ${filter === 'pending' ? 'active' : ''}`}
              onClick={() => setFilter('pending')}
            >
              Pending ({filteredTasks.filter(t => !t.completed).length})
            </button>
            <button 
              className={`filter-btn ${filter === 'completed' ? 'active' : ''}`}
              onClick={() => setFilter('completed')}
            >
              Done ({filteredTasks.filter(t => t.completed).length})
            </button>
          </div>

          {/* Task List */}
          {loading ? (
            <div className="loading">Loading tasks...</div>
          ) : filteredTasks.length === 0 ? (
            <div className="empty-state">
              <p>No tasks {filter === 'pending' ? 'pending' : filter === 'completed' ? 'completed' : 'found'}</p>
            </div>
          ) : (
            <div className="task-list">
              {filteredTasks.map(task => (
                <div 
                  key={task.id} 
                  className={`task-item ${task.completed ? 'completed' : ''} priority-${task.priority || 'medium'}`}
                >
                  <div className="task-checkbox">
                    <input 
                      type="checkbox" 
                      checked={task.completed}
                      onChange={() => completeTask(task.id)}
                    />
                  </div>
                  <div className="task-content">
                    <div className="task-title">{task.title}</div>
                    {task.description && (
                      <div className="task-description">{task.description}</div>
                    )}
                    <div className="task-meta">
                      {task.deal_id && <span className="meta-badge">Deal #{task.deal_id}</span>}
                      {task.due_date && (
                        <span className="meta-badge">
                          📅 {new Date(task.due_date).toLocaleDateString()}
                        </span>
                      )}
                      {task.priority && (
                        <span className={`meta-badge priority-${task.priority}`}>
                          {task.priority.toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Deals Tab */}
      {activeTab === 'deals' && (
        <div className="tab-content">
          {deals.length === 0 ? (
            <div className="empty-state">
              <p>No active deals</p>
            </div>
          ) : (
            <div className="deal-list">
              {deals.filter(d => d.status !== 'closed').map(deal => (
                <div key={deal.id} className={`deal-card status-${deal.status}`}>
                  <div className="deal-header">
                    <h3>{deal.borrower_name || 'Unnamed Deal'}</h3>
                    <span className="deal-status">{deal.status}</span>
                  </div>
                  <div className="deal-info">
                    <p>💰 ${parseFloat(deal.loan_amount || 0).toLocaleString()}</p>
                    {deal.property_address && (
                      <p>📍 {deal.property_address}</p>
                    )}
                  </div>
                  {deal.items_needed > 0 && (
                    <div className="deal-items-needed">
                      <strong>⚠️ {deal.items_needed} items needed</strong>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Today Tab */}
      {activeTab === 'today' && (
        <div className="tab-content">
          <div className="today-header">
            <h2>Today's Priority</h2>
            <p>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          </div>

          {todaysTasks.length === 0 ? (
            <div className="empty-state">
              <p>No tasks for today</p>
              <p style={{ fontSize: '14px', color: '#999', marginTop: '10px' }}>Great job! 🎉</p>
            </div>
          ) : (
            <div className="today-task-list">
              {todaysTasks.map(task => (
                <div 
                  key={task.id} 
                  className={`today-task priority-${task.priority || 'medium'}`}
                >
                  <div className="task-priority-indicator"></div>
                  <div className="task-info">
                    <h4>{task.title}</h4>
                    {task.description && <p>{task.description}</p>}
                  </div>
                  <button 
                    className="complete-btn"
                    onClick={() => completeTask(task.id)}
                  >
                    ✓
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="app-footer">
        <p>Last synced: {new Date().toLocaleTimeString()}</p>
      </div>
    </div>
  );
}
